import { useBackgroundProps } from "@/lib/background-context";
import ColorPicker from "./color-picker";
import { Select } from "./select";
import { RangeSlider } from "./slider";
import { Toggle } from "./toggle";
import { MediaInput } from "./media-input";
import { TextInput } from "./text-input";
import { DownloadButton } from "./download-button";
import { LiquidGlass } from "./liquid-glass";

interface Control {
  type: "slider" | "color" | "toggle" | "select" | "media-input" | "text-input" | "download";
  key: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  description?: string;
  defaultValue?: string | number | boolean;
  placeholder?: string;
  maxLength?: number;
  mediaTypeKey?: string;
  defaultImage?: string;
  defaultVideo?: string;
  downloadUrlKey?: string;
  downloadUrls?: Record<string, string>;
}

export const ControlPanel = ({ controls }: { controls: Control[] }) => {
  const { props: values, updateProp, updateProps } = useBackgroundProps();

  // A media input's default depends on its media type (an image file can't
  // play as a video), so a change of type also resets the source to that
  // type's default, in the same update: in two, the background would get
  // one render with the new type and the old source
  const setMediaType = (control: Control, value: unknown) => {
    const media = controls.find(
      (c) => c.type === "media-input" && c.mediaTypeKey === control.key,
    );
    if (!media) return updateProp(control.key, value);
    const source = value === "video" ? media.defaultVideo : media.defaultImage;
    updateProps({
      [control.key]: value,
      [media.key]: source ?? media.defaultValue,
    });
  };

  // One Control Center tile per kind of control; empty kinds get no tile
  const groups = [
    { id: "parameters", items: controls.filter((c) => c.type === "slider") },
    { id: "colors", items: controls.filter((c) => c.type === "color") },
    { id: "toggles", items: controls.filter((c) => c.type === "toggle") },
    {
      id: "options",
      items: controls.filter(
        (c) => c.type !== "slider" && c.type !== "color" && c.type !== "toggle",
      ),
    },
  ].filter((g) => g.items.length > 0);

  const renderControl = (control: Control) => {
    const safeProps = {
      label: control.label,
      value: values[control.key],
      onChange: (v: any) => updateProp(control.key, v),
      description: control.description,
    };

    switch (control.type) {
      case "slider":
        return (
          <RangeSlider
            key={control.key}
            {...safeProps}
            min={control.min ?? 0}
            max={control.max ?? 100}
            step={control.step}
            onReset={() => updateProp(control.key, control.defaultValue)}
          />
        );

      case "color":
        return (
          <ColorPicker
            key={control.key}
            {...safeProps}
            onReset={() => updateProp(control.key, control.defaultValue)}
          />
        );

      case "toggle":
        return (
          <Toggle
            key={control.key}
            {...safeProps}
          />
        );

      case "select":
        return (
          <Select
            key={control.key}
            {...safeProps}
            onChange={(v: any) => setMediaType(control, v)}
            options={control.options ?? []}
          />
        );

      case "text-input":
        return (
          <TextInput
            key={control.key}
            {...safeProps}
            placeholder={control.placeholder}
            maxLength={control.maxLength}
            onReset={() => updateProp(control.key, control.defaultValue)}
          />
        );

      case "download": {
        const urlKey = control.downloadUrlKey;
        const urlMap = control.downloadUrls || {};
        const currentKey = urlKey ? String(values[urlKey]) : "";
        const downloadUrl = urlMap[currentKey] || (control.defaultValue as string) || "";
        return (
          <DownloadButton
            key={control.key}
            label={control.label}
            description={control.description}
            url={downloadUrl}
          />
        );
      }

      case "media-input":
        const mediaType = control.mediaTypeKey
          ? (values[control.mediaTypeKey] as 'image' | 'video')
          : 'image';
        const currentDefault = mediaType === 'image'
          ? (control.defaultImage || control.defaultValue as string)
          : (control.defaultVideo || control.defaultValue as string);
        return (
          <MediaInput
            key={control.key}
            {...safeProps}
            mediaType={mediaType}
            defaultValue={currentDefault}
          />
        );

      default:
        return null;
    }
  };

  return (
    // On standard-DPI screens, 12px text with `antialiased` (body) renders
    // thin and faint: turn macOS font smoothing back on and step every
    // `text-xs` in the controls up to 13px
    <div className="flex flex-col gap-3 lowdpi:subpixel-antialiased lowdpi:[--text-xs:0.8125rem]">
      {groups.map((group, i) => (
        <LiquidGlass
          key={group.id}
          preset="tile"
          className="flex flex-col gap-3 p-3 rounded-2xl"
          // Each tile is a stacking context, so a later tile would paint
          // over a dropdown that hangs out of an earlier one. Earlier tiles
          // stack higher, since dropdowns open downward.
          style={{ zIndex: groups.length - i }}
        >
          {group.items.map(renderControl)}
        </LiquidGlass>
      ))}
    </div>
  );
};
