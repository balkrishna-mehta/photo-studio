import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Dimensions,
  StyleSheet,
  Platform,
  Alert,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import {
  Gesture,
  GestureDetector,
  // NOTE: Assuming this is wrapped by <GestureHandlerRootView> in App.js
} from "react-native-gesture-handler";

const { width, height } = Dimensions.get("window");

// --- TYPES ---
type Template = {
  id: number;
  name: string;
  bg: string;
  text: string;
  style: "script" | "serif";
};

type ElementType = "shape" | "icon" | "text";

type Element = {
  id: number;
  type: ElementType;
  name: string;
  shape?: "circle" | "square";
  icon?: string;
  text?: string;
  color: string;
  // Transformation properties (Initial state, managed by React State)
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

// --- DATA ---
const templates: Template[] = [
  {
    id: 1,
    name: "Thank You Purple",
    bg: "#E8D5F2",
    text: "thank you",
    style: "script",
  },
  {
    id: 2,
    name: "Birthday Floral",
    bg: "#FFF",
    text: "Happy birthday!",
    style: "script",
  },
  {
    id: 3,
    name: "Christmas Gold",
    bg: "#2C5F4F",
    text: "MERRY Christmas",
    style: "serif",
  },
];

const elementsList = [
  { id: 1, type: "shape", name: "Circle", shape: "circle", color: "#FF69B4" },
  { id: 2, type: "shape", name: "Square", shape: "square", color: "#87CEEB" },
  { id: 3, type: "icon", name: "Heart", icon: "♥", color: "#FF1493" },
  { id: 4, type: "icon", name: "Star", icon: "★", color: "#FFD700" },
  { id: 5, type: "icon", name: "Sparkle", icon: "✨", color: "#FFD700" },
];

// --- INITIAL LAYERS DATA (For demonstrating import/initialization) ---
const INITIAL_ELEMENTS: Element[] = [
  {
    id: 1764838921978,
    type: "icon",
    name: "Heart",
    icon: "❤️",
    color: "#ff1493",
    x: 109.33984375,
    y: 35.290374755859375,
    width: 100,
    height: 100,
    rotation: 0,
  },
  {
    id: 1764838928792,
    type: "text",
    name: "Text Layer",
    text: "N",
    color: "#000000",
    x: 114.0465475320816,
    y: 216.19140560925007,
    width: 92.10774612426758,
    height: 44.37630081176758,
    rotation: 0,
  },
];

// --- COMPONENT: MANIPULATABLE ELEMENT (Reanimated Version) ---

const ManipulatableElement = React.memo(
  ({
    element,
    isSelected,
    onSelect,
    onUpdate,
    onDelete,
  }: {
    element: Element;
    isSelected: boolean;
    onSelect: () => void;
    onUpdate: (id: number, props: Partial<Element>) => void;
    onDelete: (id: number) => void;
  }) => {
    // Shared Values for UI Thread management
    const translateX = useSharedValue(element.x);
    const translateY = useSharedValue(element.y);
    const widthVal = useSharedValue(element.width);
    const heightVal = useSharedValue(element.height);
    const rotateVal = useSharedValue(element.rotation);

    // Stored offsets for continuous movement
    const context = useSharedValue({ x: element.x, y: element.y });
    const scaleContext = useSharedValue({
      w: element.width,
      h: element.height,
    });
    const rotateContext = useSharedValue(element.rotation);

    // Sync props from React State to Shared Values on initial load or parent update
    useEffect(() => {
      // We use withTiming for smooth transition when state changes externally (e.g. from load/template)
      translateX.value = withTiming(element.x, { duration: 150 });
      translateY.value = withTiming(element.y, { duration: 150 });
      widthVal.value = withTiming(element.width, { duration: 150 });
      heightVal.value = withTiming(element.height, { duration: 150 });
      rotateVal.value = withTiming(element.rotation, { duration: 150 });

      // Update context values immediately so future gestures start from the correct position
      context.value = { x: element.x, y: element.y };
      scaleContext.value = { w: element.width, h: element.height };
      rotateContext.value = element.rotation;
    }, [
      element.id,
      element.x,
      element.y,
      element.width,
      element.height,
      element.rotation,
    ]);

    // Function to sync final values back to React state (runs on JS thread)
    const syncFinalState = (newProps: Partial<Element>) => {
      onUpdate(element.id, newProps);
    };

    // --- 1. DRAG GESTURE ---
    const dragGesture = Gesture.Pan()
      .onStart(() => {
        runOnJS(onSelect)();
        context.value = { x: translateX.value, y: translateY.value };
      })
      .onUpdate((e) => {
        translateX.value = e.translationX + context.value.x;
        translateY.value = e.translationY + context.value.y;
      })
      .onEnd(() => {
        runOnJS(syncFinalState)({
          x: translateX.value,
          y: translateY.value,
        });
      });

    // --- 2. RESIZE GESTURE (Bottom Right Handle) ---
    const resizeGesture = Gesture.Pan()
      .onStart(() => {
        scaleContext.value = { w: widthVal.value, h: heightVal.value };
      })
      .onUpdate((e) => {
        // Scale Width based on X translation, Scale Height based on Y translation
        widthVal.value = Math.max(40, scaleContext.value.w + e.translationX);
        heightVal.value = Math.max(40, scaleContext.value.h + e.translationY);
      })
      .onEnd(() => {
        // Save final size back to React state
        runOnJS(syncFinalState)({
          width: widthVal.value,
          height: heightVal.value,
        });
      });

    // --- 3. ROTATE GESTURE (Bottom Center Handle) ---
    const rotateGesture = Gesture.Pan()
      .onStart(() => {
        rotateContext.value = rotateVal.value;
      })
      .onUpdate((e) => {
        // Rotation: Map X movement to rotation degree.
        // The inverse feeling is now corrected: moving right (positive dx) increases degrees.
        rotateVal.value = rotateContext.value + e.translationX / 2.5;
      })
      .onEnd(() => {
        // Save final rotation back to React state
        runOnJS(syncFinalState)({
          rotation: rotateVal.value,
        });
      });

    // --- Animated Styles ---
    const elementStyle = useAnimatedStyle(() => {
      return {
        position: "absolute", // Need this here for the wrapper style
        left: translateX.value,
        top: translateY.value,
        width: widthVal.value,
        height: heightVal.value,
        transform: [{ rotate: `${rotateVal.value}deg` }],
        // Z-index based on selection status
        zIndex: isSelected ? 9999 : 1,
      };
    });

    const fontSizeStyle = useAnimatedStyle(() => {
      const fontSize = heightVal.value * 0.4;
      return {
        fontSize: fontSize,
        color: element.color,
        textAlign: "center",
        fontWeight: "600",
      };
    });

    const iconStyle = useAnimatedStyle(() => {
      const iconSize = widthVal.value / 1.5;
      return {
        fontSize: iconSize,
        color: element.color,
      };
    });

    // Render Inner Content
    const renderContent = () => {
      if (element.type === "shape") {
        return (
          <View
            style={{
              flex: 1,
              backgroundColor: element.color,
              borderRadius: element.shape === "circle" ? 9999 : 0,
            }}
          />
        );
      }
      if (element.type === "icon") {
        return (
          <View style={styles.centerContent}>
            <Animated.Text style={iconStyle}>{element.icon}</Animated.Text>
          </View>
        );
      }
      if (element.type === "text") {
        return (
          <View style={styles.centerContent}>
            <Animated.Text style={fontSizeStyle}>{element.text}</Animated.Text>
          </View>
        );
      }
      return null;
    };

    return (
      <GestureDetector gesture={dragGesture}>
        <Animated.View style={[styles.elementContainer, elementStyle]}>
          {/* Element Content */}
          <View style={{ width: "100%", height: "100%" }}>
            {renderContent()}
          </View>

          {/* SELECTION UI */}
          {isSelected && (
            <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
              {/* 1. The Purple Border */}
              <View style={styles.selectionBorder} />

              {/* 2. Delete Button (Top Right) - High Z-Index */}
              <TouchableOpacity
                onPress={() => onDelete(element.id)}
                style={styles.deleteButton}
              >
                <Text style={styles.deleteButtonText}>✕</Text>
              </TouchableOpacity>

              {/* 3. Resize Handle (Bottom Right) */}
              <GestureDetector gesture={resizeGesture}>
                <Animated.View
                  style={[styles.cornerHandle, { bottom: -8, right: -8 }]}
                >
                  <View style={styles.handleDot} />
                </Animated.View>
              </GestureDetector>

              {/* 4. Rotate Handle (Bottom Center) */}
              <GestureDetector gesture={rotateGesture}>
                <Animated.View style={styles.rotateContainer}>
                  <View style={styles.rotateLine} />
                  <View style={styles.rotateKnob}>
                    <Text style={{ fontSize: 12, color: "#333" }}>↻</Text>
                  </View>
                </Animated.View>
              </GestureDetector>

              {/* 5. Visual Handles (Non-interactive) */}
              <View style={[styles.cornerHandle, { top: -8, left: -8 }]}>
                <View style={styles.handleDot} />
              </View>
              <View style={[styles.cornerHandle, { top: -8, right: -8 }]}>
                <View style={styles.handleDot} />
              </View>
              <View style={[styles.cornerHandle, { bottom: -8, left: -8 }]}>
                <View style={styles.handleDot} />
              </View>
            </View>
          )}
        </Animated.View>
      </GestureDetector>
    );
  }
);

// --- MAIN SCREEN ---
export default function HomeScreen() {
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(
    null
  );
  const [activeSheet, setActiveSheet] = useState<
    "design" | "elements" | "text" | "export" | null
  >(null);
  const [canvasElements, setCanvasElements] = useState<Element[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<number | null>(
    null
  );
  const [inputText, setInputText] = useState("");
  const [exportedJson, setExportedJson] = useState("");

  const canvasRef = useRef(null); // Ref for ViewShot

  // Feature 1: Initialization from useEffect
  useEffect(() => {
    // Load initial elements to demonstrate the data structure persistence
    setCanvasElements(INITIAL_ELEMENTS);
  }, []); // Runs only once on mount

  // --- Export Functions ---

  // Feature 2: Export Layers (JSON Array)
  const exportLayers = () => {
    // The order of elements in canvasElements array already represents the Z-index.
    const exportableData = canvasElements.map((el) => ({
      id: el.id,
      type: el.type,
      name: el.name,
      shape: el.shape,
      icon: el.icon,
      text: el.text,
      color: el.color,
      // The transformation values are saved directly
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      rotation: el.rotation,
    }));

    const json = JSON.stringify(exportableData, null, 2);
    setExportedJson(json);
    setActiveSheet("export");
  };

  // Feature 3: Export Canvas as Image (Conceptual RN implementation)
  const exportImage = () => {
    // In a real React Native environment, you would use a library like
    // `react-native-view-shot` to capture the <View> referenced by canvasRef.

    // Example conceptual code (requires react-native-view-shot to work):
    /*
    ViewShot.takeSnapshot(canvasRef.current, {
        format: "png",
        quality: 0.8,
    }).then(
        uri => {
            // Then use Linking or CameraRoll to save the URI
            Alert.alert("Image Saved", `Image URI: ${uri}`);
        },
        error => console.error("Oops, snapshot failed", error)
    );
    */

    // For this environment, we just show an explanation in the modal
    setExportedJson(
      "To export the canvas as an image (PNG/JPG) in a React Native app, you must install and use the `react-native-view-shot` library. The implementation requires referencing the canvas <View> with a ref (e.g., `canvasRef`) and calling `ViewShot.takeSnapshot(canvasRef.current, ...)`."
    );
    setActiveSheet("export");
  };

  // --- UI Logic ---
  const selectTemplate = (template: Template) => {
    setSelectedTemplate(template);
    setCanvasElements([
      {
        id: Date.now(),
        type: "text",
        name: "Main Text",
        text: template.text,
        color: "#000000",
        x: width / 2 - 100,
        y: height / 3,
        width: 200,
        height: 100,
        rotation: 0,
      },
    ]);
    setActiveSheet(null);
  };

  const addElement = (item: any) => {
    const newEl: Element = {
      id: Date.now(),
      type: item.type as ElementType,
      name: item.name,
      shape: item.shape,
      icon: item.icon,
      color: item.color,
      x: width / 2 - 50,
      y: height / 2 - 50,
      width: 100,
      height: 100,
      rotation: 0,
    };
    setCanvasElements((prev) => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    setActiveSheet(null);
  };

  const addTextToCanvas = () => {
    if (!inputText.trim()) return;
    const newEl: Element = {
      id: Date.now(),
      type: "text",
      name: "Text Layer",
      text: inputText,
      color: "#000000",
      x: width / 2 - 75,
      y: height / 2 - 40,
      width: 150,
      height: 80,
      rotation: 0,
    };
    setCanvasElements((prev) => [...prev, newEl]);
    setSelectedElementId(newEl.id);
    setInputText("");
    setActiveSheet(null);
  };

  const updateElement = (id: number, props: Partial<Element>) => {
    setCanvasElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, ...props } : el))
    );
  };

  const deleteElement = (id: number) => {
    setCanvasElements((prev) => prev.filter((el) => el.id !== id));
    setSelectedElementId(null);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerText}>Design Studio</Text>
        <View style={styles.exportButtons}>
          <ExportButton title="Export Layers (JSON)" onPress={exportLayers} />
          <ExportButton
            title="Export Image (RN ViewShot)"
            onPress={exportImage}
          />
        </View>
      </View>

      {/* Canvas Area */}
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => setSelectedElementId(null)}
        style={styles.canvasArea}
      >
        <View
          // Ref is needed for image capture libraries like react-native-view-shot
          ref={canvasRef}
          style={[
            styles.canvasBoard,
            { backgroundColor: selectedTemplate?.bg || "#fff" },
          ]}
        >
          {/* Elements are rendered in order, which defines the z-index */}
          {canvasElements.map((el, index) => (
            <ManipulatableElement
              key={el.id}
              element={{ ...el }} // Pass explicit Z-index
              isSelected={selectedElementId === el.id}
              onSelect={() => setSelectedElementId(el.id)}
              onUpdate={updateElement}
              onDelete={deleteElement}
            />
          ))}
        </View>
      </TouchableOpacity>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        <NavButton
          title="Design"
          isActive={activeSheet === "design"}
          onPress={() => setActiveSheet("design")}
        />
        <NavButton
          title="Elements"
          isActive={activeSheet === "elements"}
          onPress={() => setActiveSheet("elements")}
        />
        <NavButton
          title="Text"
          isActive={activeSheet === "text"}
          onPress={() => setActiveSheet("text")}
        />
      </View>

      {/* --- BOTTOM SHEETS --- */}

      {/* Design Sheet */}
      <CustomBottomSheet
        visible={activeSheet === "design"}
        onClose={() => setActiveSheet(null)}
        title="Templates (Replaces Current)"
      >
        <View style={styles.gridContainer}>
          {templates.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => selectTemplate(t)}
              style={[styles.templateCard, { backgroundColor: t.bg }]}
            >
              <Text style={{ color: "#333", fontWeight: "bold" }}>
                {t.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </CustomBottomSheet>

      {/* Elements Sheet */}
      <CustomBottomSheet
        visible={activeSheet === "elements"}
        onClose={() => setActiveSheet(null)}
        title="Elements"
      >
        <View style={styles.gridContainer}>
          {elementsList.map((e) => (
            <TouchableOpacity
              key={e.id}
              onPress={() => addElement(e)}
              style={styles.elementCard}
            >
              <Text style={{ fontSize: 24 }}>
                {e.icon || (e.shape === "circle" ? "●" : "■")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </CustomBottomSheet>

      {/* Text Sheet */}
      <CustomBottomSheet
        visible={activeSheet === "text"}
        onClose={() => setActiveSheet(null)}
        title="Add Text"
      >
        <View style={{ padding: 20 }}>
          <TextInput
            placeholder="Type your text..."
            placeholderTextColor="#999"
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
          />
          <TouchableOpacity onPress={addTextToCanvas} style={styles.addButton}>
            <Text style={{ color: "white", fontWeight: "bold" }}>
              Add to Canvas
            </Text>
          </TouchableOpacity>
        </View>
      </CustomBottomSheet>

      {/* Export Output Modal */}
      <CustomBottomSheet
        visible={activeSheet === "export"}
        onClose={() => setActiveSheet(null)}
        title="Export Data"
      >
        <View style={styles.jsonOutputContainer}>
          <ScrollView>
            <Text style={styles.jsonOutputText}>{exportedJson}</Text>
          </ScrollView>
          <TouchableOpacity
            style={styles.copyButton}
            onPress={async () => {
              await Clipboard.setStringAsync(exportedJson);
              Alert.alert("Copied!", "JSON data has been copied to clipboard.");
            }}
          >
            <Text style={{ color: "white", fontWeight: "bold" }}>
              Copy to Clipboard
            </Text>
          </TouchableOpacity>
        </View>
      </CustomBottomSheet>
    </View>
  );
}

// --- HELPER COMPONENTS ---

const ExportButton = ({ title, onPress }: any) => (
  <TouchableOpacity onPress={onPress} style={styles.exportBtn}>
    <Text style={styles.exportBtnText}>{title}</Text>
  </TouchableOpacity>
);

const CustomBottomSheet = ({ visible, onClose, title, children }: any) => (
  <Modal
    visible={visible}
    transparent
    animationType="slide"
    onRequestClose={onClose}
  >
    <TouchableOpacity
      style={styles.modalOverlay}
      activeOpacity={1}
      onPress={onClose}
    >
      <TouchableOpacity activeOpacity={1} style={styles.modalContent}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={{ color: "#999" }}>Close</Text>
          </TouchableOpacity>
        </View>
        {children}
      </TouchableOpacity>
    </TouchableOpacity>
  </Modal>
);

const NavButton = ({ title, isActive, onPress }: any) => (
  <TouchableOpacity onPress={onPress} style={styles.navBtn}>
    <Text
      style={{
        color: isActive ? "#06B6D4" : "#fff",
        fontWeight: isActive ? "bold" : "normal",
      }}
    >
      {title}
    </Text>
  </TouchableOpacity>
);

// --- STYLES ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#121212",
  },
  header: {
    paddingTop: Platform.OS === "android" ? 50 : 60,
    paddingBottom: 15,
    paddingHorizontal: 20,
    backgroundColor: "#1E1E1E",
    borderBottomWidth: 1,
    borderBottomColor: "#333",
  },
  headerText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  exportButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  exportBtn: {
    backgroundColor: "#333",
    padding: 8,
    borderRadius: 6,
  },
  exportBtnText: {
    color: "#fff",
    fontSize: 12,
  },
  canvasArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000",
  },
  canvasBoard: {
    width: width - 40,
    height: height * 0.6,
    borderRadius: 8,
    overflow: "hidden",
    position: "relative", // Crucial for absolute positioned elements
  },
  bottomNav: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "#1E1E1E",
    paddingBottom: 30,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#333",
  },
  navBtn: {
    alignItems: "center",
    padding: 10,
  },

  // Element Specific Styles
  elementContainer: {
    overflow: "visible",
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  selectionBorder: {
    borderWidth: 2,
    borderColor: "#8B5CF6", // Purple
    width: "100%",
    height: "100%",
    position: "absolute",
  },
  cornerHandle: {
    position: "absolute",
    width: 30,
    height: 30,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  handleDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#8B5CF6",
  },
  deleteButton: {
    position: "absolute",
    top: -12,
    right: -12,
    backgroundColor: "#EF4444", // Red
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
    zIndex: 10000, // Highest Z-Index
    elevation: 10,
  },
  deleteButtonText: {
    color: "white",
    fontSize: 10,
    fontWeight: "bold",
  },
  rotateContainer: {
    position: "absolute",
    bottom: -40,
    left: "50%",
    marginLeft: -15,
    width: 30,
    height: 40,
    alignItems: "center",
    zIndex: 10,
  },
  rotateLine: {
    width: 2,
    height: 15,
    backgroundColor: "#8B5CF6",
    position: "absolute",
    top: -15,
  },
  rotateKnob: {
    width: 24,
    height: 24,
    backgroundColor: "white",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#8B5CF6",
  },

  // Modal / Sheet Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#1E1E1E",
    borderTopRightRadius: 20,
    borderTopLeftRadius: 20,
    maxHeight: "70%", // Allow taller for JSON export
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#333",
  },
  modalTitle: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
  },
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 16,
    gap: 12,
  },
  templateCard: {
    width: "47%",
    height: 100,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  elementCard: {
    width: "30%",
    height: 80,
    backgroundColor: "#333",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  textInput: {
    backgroundColor: "#333",
    color: "white",
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    fontSize: 16,
  },
  addButton: {
    backgroundColor: "#06B6D4",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  jsonOutputContainer: {
    padding: 20,
    marginBottom: 60,
    flex: 1,
  },
  jsonOutputText: {
    color: "#E0E0E0",
    fontSize: 12,
    backgroundColor: "#333",
    padding: 10,
    borderRadius: 4,
    fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace",
  },
  copyButton: {
    backgroundColor: "#8B5CF6",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 15,
    marginBottom: 20,
  },
});
