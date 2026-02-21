const BIAS_LABELS: Record<string, string> = {
  left: "Left",
  "center-left": "Ctr-Left",
  center: "Center",
  "center-right": "Ctr-Right",
  right: "Right",
};

const BIAS_STYLES: Record<string, string> = {
  left: "bg-blue-700 text-white",
  "center-left": "bg-blue-400 text-white",
  center: "bg-gray-500 text-white",
  "center-right": "bg-red-400 text-white",
  right: "bg-red-700 text-white",
};

export default function BiasTag({ bias }: { bias: string }) {
  return (
    <span
      className={`inline-block text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-sm ${BIAS_STYLES[bias] ?? "bg-gray-300 text-black"}`}
    >
      {BIAS_LABELS[bias] ?? bias}
    </span>
  );
}
