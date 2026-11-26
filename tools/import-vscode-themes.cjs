// Run with the extensions directory from an installed VS Code build.
const fs = require("node:fs");
const path = require("node:path");

const root = process.argv[2];
if (!root) throw new Error("Usage: node tools/import-vscode-themes.cjs <VS Code extensions directory>");
const out = path.join(__dirname, "../ui/themes.js");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));

const families = [
  ["vscode-2026", "Blueberry Slate", "Dark 2026", "Light 2026"],
  ["vscode-modern", "Rainy Rooftop", "Dark Modern", "Light Modern"],
  ["vscode-plus", "Steel Bluebell", "Dark+", "Light+"],
  ["visual-studio", "Pencil & Porcelain", "Visual Studio Dark", "Visual Studio Light"],
  ["high-contrast", "Campfire Contrast", "Default High Contrast", "Default High Contrast Light"],
  ["solarized", "Teal & Toast", "Solarized Dark", "Solarized Light"]
];

const folioLabels = {
  Abyss:"Midnight Tide",
  "Kimbie Dark":"Cinnamon Sand",
  Monokai:"Olive Pebble",
  "Monokai Dimmed":"Charcoal Mist",
  "Quiet Light":"Lavender Hush",
  Red:"Cherry Jam",
  "Tomorrow Night Blue":"Moonlit Denim"
};

const sources = new Map();
for (const entry of fs.readdirSync(root).sort()) {
  if (!entry.startsWith("theme-")) continue;
  const directory = path.join(root, entry);
  const manifest = read(path.join(directory, "package.json"));
  if (!manifest.contributes?.themes) continue;
  const localized = path.join(directory, "package.nls.json");
  const labels = fs.existsSync(localized) ? read(localized) : {};
  for (const theme of manifest.contributes.themes) {
    const id = theme.id || theme.label;
    if (sources.has(id)) throw new Error("Duplicate VS Code theme ID: " + id);
    sources.set(id, {
      label:labels[theme.label.replace(/^%|%$/g, "")] || theme.label,
      mode:["vs", "hc-light"].includes(theme.uiTheme) ? "light" : "dark",
      highContrast:theme.uiTheme.startsWith("hc-"),
      file:path.join(directory, theme.path)
    });
  }
}

function colors(file) {
  const theme = read(file);
  const inherited = theme.include ? colors(path.resolve(path.dirname(file), theme.include)) : {};
  return {...inherited, ...theme.colors};
}

function rgb(hex) {
  const raw = hex.slice(1, 7);
  return [0, 2, 4].map(i => parseInt(raw.slice(i, i + 2), 16));
}

function hex(channels) {
  return "#" + channels.map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, "0")).join("");
}

function mix(from, to, amount) {
  const target = rgb(to);
  return hex(rgb(from).map((component, i) => component + (target[i] - component) * amount));
}

function brightness(color) {
  const linear = rgb(color).map(value => {
    const channel = value / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}

function contrast(a, b) {
  const x = brightness(a), y = brightness(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

function readable(color, backgrounds, minimum) {
  const fits = candidate => backgrounds.every(background => contrast(candidate, background) >= minimum);
  if (fits(color)) return color;
  for (let step = 1; step <= 20; step++) {
    for (const end of ["#ffffff", "#000000"]) {
      const candidate = mix(color, end, step / 20);
      if (fits(candidate)) return candidate;
    }
  }
  return contrast("#ffffff", backgrounds[0]) > contrast("#000000", backgrounds[0]) ? "#ffffff" : "#000000";
}

function complete(palette, mode) {
  const backgrounds = [palette.bg, palette.surface, palette.raised, palette.soft];
  const ink = readable(palette.ink, backgrounds, 4.5);
  const muted = readable(palette.muted, backgrounds, 4.5);
  const aux = readable(palette.accent, backgrounds, 4.5);
  return {
    ...palette, ink, muted, aux,
    "accent-ink":readable(ink, [palette.accent], 4.5),
    focus:readable(palette.accent, [palette.surface], 3),
    glass:palette.surface + "e8",
    shadow:mode === "dark" ? "#00000055" : "#27272727",
    "paper-bg":mode === "dark" ? "#eeeeee" : palette.bg,
    bar:palette.accent,
    "scroll-thumb":readable(muted, [palette.surface], 3),
    selection:palette.accent + "75"
  };
}

function extract(theme) {
  const original = colors(theme.file);
  const dark = theme.mode === "dark";
  function pick(keys, fallback, background) {
    for (const key of keys) {
      const value = original[key];
      if (typeof value !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value)) continue;
      const alpha = value.length === 9 ? parseInt(value.slice(7), 16) / 255 : 1;
      if (alpha > .15) return alpha === 1 ? value.toLowerCase() : mix(background, value, alpha);
    }
    return fallback;
  }
  const base = dark ? (theme.highContrast ? "#000000" : "#1e1e1e") : "#ffffff";
  const bg = pick(["editor.background"], base, base);
  const surface = pick(["sideBar.background","titleBar.activeBackground","editorWidget.background"], bg, bg);
  const ink = pick(["editor.foreground","foreground","sideBar.foreground"], dark ? "#dddddd" :
    (theme.highContrast ? "#000000" : "#242424"), bg);
  const accent = pick(["button.background","progressBar.background","focusBorder","textLink.foreground"],
    dark ? (theme.highContrast ? "#f38518" : "#5995cf") : "#005fb8", surface);
  const hover = pick(["list.hoverBackground","tab.inactiveBackground","editorWidget.background"], mix(surface, ink, .09), surface);
  return {
    bg, surface, ink, accent,
    raised:mix(hover, surface, .28),
    soft:mix(hover, surface, .65),
    muted:pick(["descriptionForeground","tab.inactiveForeground","sideBar.foreground"], mix(ink, surface, .25), surface),
    line:pick(["contrastBorder","sideBar.border","editorGroup.border"], mix(surface, ink, theme.highContrast ? .74 : .23), surface)
  };
}

function opposite(palette, mode) {
  const light = mode === "light";
  function tint(color) {
    const channels = rgb(color);
    const middle = (Math.min(...channels) + Math.max(...channels)) / 2;
    const base = light ? 241 - (middle - 25) * .43 : 32 - (middle - 240) * .43;
    return hex(channels.map(value => base + (value - middle) * .27));
  }
  return {
    bg:tint(palette.bg), surface:tint(palette.surface), raised:tint(palette.raised),
    soft:tint(palette.soft), line:tint(palette.line),
    ink:mix(palette.ink, light ? "#151515" : "#eeeeee", .88),
    muted:mix(palette.muted, light ? "#434343" : "#c0c0c0", .8),
    accent:mix(palette.accent, light ? "#292929" : "#dddddd", .22)
  };
}

const catalog = {
  "paper-ink": {
    label:"Cocoa & Parchment",
    dark:complete({bg:"#211d19",surface:"#292420",raised:"#38302a",soft:"#302923",ink:"#efe2cc",
      muted:"#c3b29b",line:"#4a3e33",accent:"#d28c72"}, "dark"),
    light:{bg:"#f4efe4",surface:"#fbf8f0",raised:"#e9e2d4",soft:"#f1ebdf",ink:"#242724",
      muted:"#575b53",line:"#d9d0c1",accent:"#a04432","accent-ink":"#fffbf1",aux:"#963c2e",
      glass:"#fbf8f0e6",shadow:"#43301e29",focus:"#a04432","paper-bg":"#faf6ee",
      bar:"#a04432","scroll-thumb":"#a79b89",selection:"#e4bf6e8f"}
  }
};
const joined = new Set(families.flatMap(([, , dark, light]) => [dark, light]));
for (const [name, source] of sources) {
  if (joined.has(name)) continue;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const base = "vscode-" + slug;
  const displayName = folioLabels[name] ?? source.label + " Palette";
  let id = base, label = displayName;
  for (let suffix = 2; families.some(([key]) => key === id); suffix++) id = base + "-" + suffix;
  const usedLabels = [catalog["paper-ink"].label, ...families.map(([, label]) => label)];
  for (let suffix = 2; usedLabels.includes(label); suffix++) label = displayName + " (" + suffix + ")";
  families.push([id, label, source.mode === "dark" ? name : null, source.mode === "light" ? name : null]);
}

for (const [id, label, darkName, lightName] of families) {
  const dark = sources.get(darkName), light = sources.get(lightName);
  if ((darkName && !dark) || (lightName && !light)) throw new Error("Missing VS Code source for " + label);
  const darkPalette = dark ? extract(dark) : null;
  const lightPalette = light ? extract(light) : null;
  catalog[id] = {
    label,
    dark:complete(darkPalette || opposite(lightPalette, "dark"), "dark"),
    light:complete(lightPalette || opposite(darkPalette, "light"), "light"),
    source:{dark:darkName, light:lightName}
  };
}

const version = read(path.join(root,"../package.json")).version;
fs.writeFileSync(out, "// Generated by tools/import-vscode-themes.cjs from VS Code " + version + ".\n" +
  "window.folioThemes = " + JSON.stringify(catalog, null, 2) + ";\n");
console.log("Imported " + sources.size + " built-in palettes into " + (Object.keys(catalog).length - 1) + " VS Code theme families.");
