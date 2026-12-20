import {
  CameraIcon,
  CheckIcon,
  PlayIcon,
  RecordIcon,
  StopCircleIcon,
  VideoCameraIcon,
  WrenchIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  captureScreenshot,
  cn,
  getCanvasElement,
  isRecordingSupported,
  type RecordingController,
  startCanvasRecording,
} from "@/lib/utils";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { notify } from "@/components/ui/toaster";

interface ToolButtonProps {
  className?: string;
  mobile?: boolean;
  backgroundName?: string;
  screenshotDelay?: number;
  maxRecordingDuration?: number;
  onRecordingStateChange?: (isRecording: boolean) => void;
  onRegisterStop?: (stopFn: () => void) => void;
}

const ToolButton = ({
  className,
  mobile = false,
  backgroundName = "background",
  screenshotDelay = 0,
  maxRecordingDuration = 30000,
  onRecordingStateChange,
  onRegisterStop,
}: ToolButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const recorderRef = useRef<RecordingController | null>(null);
  const recordingStartTimeRef = useRef<number | null>(null);
  // Which button briefly shows a check mark (the phone stand-in for a toast)
  const [saved, setSaved] = useState<"shot" | "video" | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flashSaved = (which: "shot" | "video") => {
    clearTimeout(savedTimerRef.current);
    setSaved(which);
    savedTimerRef.current = setTimeout(() => setSaved(null), 1500);
  };

  useEffect(() => () => clearTimeout(savedTimerRef.current), []);

  const stopRecording = useCallback(() => {
    if (recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
      recordingStartTimeRef.current = null;
      setRecordingElapsedMs(0);
      setIsRecording(false);
      onRecordingStateChange?.(false);
    }
  }, [onRecordingStateChange]);

  useEffect(() => {
    onRegisterStop?.(stopRecording);
  }, [onRegisterStop, stopRecording]);

  useEffect(() => {
    if (!isRecording || recordingStartTimeRef.current === null) {
      return;
    }

    const updateElapsed = () => {
      if (recordingStartTimeRef.current === null) {
        return;
      }
      setRecordingElapsedMs(Date.now() - recordingStartTimeRef.current);
    };

    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 250);

    return () => window.clearInterval(intervalId);
  }, [isRecording]);

  const formatRecordingTime = (elapsedMs: number) => {
    const totalSeconds = Math.floor(elapsedMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  const handleScreenshot = async () => {
    const canvas = getCanvasElement();
    const filename = `drapes-${backgroundName.toLowerCase().replace(/\s+/g, "-")}`;
    const result = await captureScreenshot(canvas, {
      delay: screenshotDelay,
      filename,
      format: "png",
    });

    if (result.success) {
      flashSaved("shot");
      notify.success("Screenshot saved", {
        description: `${filename}.png`,
        icon: CameraIcon,
        desktopOnly: true,
      });
    } else {
      notify.error("Screenshot failed", { description: result.error });
    }
  };

  const handleRecordToggle = () => {
    if (isRecording) {
      stopRecording();
    } else {
      const { supported, reason } = isRecordingSupported();
      if (!supported) {
        notify.error("Can't record here", {
          description: reason ?? "Recording is not supported in this browser.",
        });
        return;
      }

      const canvas = getCanvasElement();
      const filename = `drapes-${backgroundName.toLowerCase().replace(/\s+/g, "-")}`;

      const controller = startCanvasRecording(
        canvas,
        {
          frameRate: 30,
          maxDuration: maxRecordingDuration,
          filename,
        },
        // Runs however the recording ends (stop button, time limit, switch
        // of background), once the file download has been triggered
        () => {
          recordingStartTimeRef.current = null;
          setRecordingElapsedMs(0);
          setIsRecording(false);
          onRecordingStateChange?.(false);
          recorderRef.current = null;
          flashSaved("video");
          notify.success("Recording saved", {
            description: `${filename}.webm`,
            icon: VideoCameraIcon,
            desktopOnly: true,
          });
        },
      );

      if (controller) {
        recorderRef.current = controller;
        recordingStartTimeRef.current = Date.now();
        setRecordingElapsedMs(0);
        setIsRecording(true);
        onRecordingStateChange?.(true);
        notify.info("Recording started", {
          description: `Stops on its own after ${Math.round(maxRecordingDuration / 1000)}s.`,
          icon: RecordIcon,
          iconClassName: "text-red-400",
          desktopOnly: true, // the red stop button + timer says it on phones
        });
      } else {
        notify.error("Couldn't start recording", {
          description: "No background canvas was found on the page.",
        });
      }
    }
  };

  const leftTools = [
    {
      icon: CameraIcon,
      label: "Screenshot",
      onClick: handleScreenshot,
      disabled: false,
    },
  ];

  const rightTools = [
    {
      icon: isRecording ? StopCircleIcon : PlayIcon,
      label: isRecording ? "Stop Recording" : "Record",
      onClick: handleRecordToggle,
      isRecording,
    },
  ];

  // Mobile: both tools sit directly in the title bar as plain icons, always
  // visible (no toggle, no glass background to clash with the bar's corners).
  if (mobile) {
    return (
      <div className={cn(className, "flex shrink-0 items-center gap-1")}>
        <button
          type="button"
          onClick={handleScreenshot}
          title="Screenshot"
          aria-label="Screenshot"
          className="p-1.5 cursor-pointer text-base-content/70 transition-[color,opacity,scale] duration-150 hover:text-base-content active:scale-90 active:opacity-70"
        >
          {saved === "shot" ? (
            <CheckIcon weight="bold" size={23} className="text-emerald-400" />
          ) : (
            <CameraIcon weight="duotone" size={23} />
          )}
        </button>
        <button
          type="button"
          onClick={handleRecordToggle}
          title={isRecording ? "Stop Recording" : "Record"}
          aria-label={isRecording ? "Stop recording" : "Record"}
          className={cn(
            "flex items-center gap-1.5 p-1.5 cursor-pointer transition-[color,opacity,scale] duration-150 active:scale-90 active:opacity-70",
            isRecording
              ? "text-red-500 animate-pulse"
              : "text-base-content/70 hover:text-base-content",
          )}
        >
          {isRecording ? (
            <StopCircleIcon weight="duotone" size={23} />
          ) : saved === "video" ? (
            <CheckIcon weight="bold" size={22} className="text-emerald-400" />
          ) : (
            <VideoCameraIcon weight="duotone" size={22} />
          )}
          {isRecording && (
            <span className="min-w-11 text-sm font-medium tabular-nums">
              {formatRecordingTime(recordingElapsedMs)}
            </span>
          )}
        </button>
      </div>
    );
  }

  // Desktop: the menu items are frosted popovers
  const itemPreset = "popover";

  return (
    <div
      className={cn(
        className,
        "flex items-center justify-center md:-translate-x-1/2",
      )}
    >
      {leftTools.map((item, index) => (
        <LiquidGlass
          as="button"
          preset={itemPreset}
          press
          type="button"
          key={item.label}
          onClick={item.onClick}
          disabled={item.disabled}
          title={item.label}
          className={cn(
            "p-2 rounded-full cursor-pointer text-base-content/70 transition-all duration-200",
            isOpen
              ? "opacity-100 scale-100 mr-2"
              : "opacity-0 scale-0 w-0 pointer-events-none",
            item.disabled && "opacity-50 cursor-not-allowed",
          )}
          style={{
            transitionDelay: isOpen
              ? `${index * 50}ms`
              : `${(leftTools.length - index - 1) * 50}ms`,
          }}
        >
          <item.icon weight="duotone" size={23} />
        </LiquidGlass>
      ))}

      <LiquidGlass
        as="button"
        preset="button"
        press
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? "Close tools" : "Open tools"}
        aria-expanded={isOpen}
        className={cn(
          "p-2 rounded-full cursor-pointer text-base-content/70 transition-all duration-200",
          isOpen && "rotate-90",
        )}
      >
        {isOpen ? (
          <XIcon size={23} />
        ) : (
          <WrenchIcon weight="duotone" size={23} />
        )}
      </LiquidGlass>

      {rightTools.map((item, index) => (
        <LiquidGlass
          as="button"
          preset={itemPreset}
          press
          type="button"
          key={item.label}
          onClick={item.onClick}
          title={item.label}
          className={cn(
            "flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200",
            isOpen
              ? "opacity-100 scale-100 ml-2 px-2 py-2"
              : "opacity-0 scale-0 w-0 pointer-events-none",
            item.label.includes("Record") && item.isRecording
              ? "text-red-500 bg-red-500/20 animate-pulse"
              : "text-base-content/70",
          )}
          style={{
            transitionDelay: isOpen
              ? `${index * 50}ms`
              : `${(rightTools.length - index - 1) * 50}ms`,
          }}
        >
          <item.icon weight="duotone" size={23} />
          {item.isRecording && (
            <span className="min-w-11 text-sm font-medium tabular-nums">
              {formatRecordingTime(recordingElapsedMs)}
            </span>
          )}
        </LiquidGlass>
      ))}
    </div>
  );
};

export default ToolButton;
