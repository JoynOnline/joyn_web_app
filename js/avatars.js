// avatarIndex is persisted. Reserve 0–9 for existing web/mobile choices and 99 for no selection.
window.JoynAvatars = (() => {
  const first = 10;
  // Append new entries only. Changing the order changes saved party profiles.
  const names = [
    "B1", "B2", "B3", "B4", "B5", "B6", "B7",
    "J01", "J02", "J03", "J05", "J06", "J08", "J09", "J10", "J11",
    "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10", "P11", "P12",
    "Boba", "Bolt", "Mochi", "Orbit", "Pip", "Scout",
  ];
  const options = names.map((name, i) => ({ name, index: first + i }));
  const legacy = [
    ["🐰", "#ffd6e8", "#f599c2"],
    ["🦉", "#d9c2ff", "#8e6fce"],
    ["🐯", "#ffcb8e", "#f57c3c"],
    ["🧑‍💼", "#f8c6d8", "#e187a6"],
    ["🦸", "#b3e5fc", "#4fa3d1"],
    ["💼", "#a1c4fd", "#6e9bd9"],
    ["🎌", "#ffe29f", "#ffa751"],
    ["👩‍💼", "#cfd9df", "#8b9fa8"],
    ["👨‍💼", "#ffb88c", "#ff7e5f"],
  ];

  function image(src) {
    return `<img class="joyn-face" src="${src}" alt="" decoding="async">`;
  }

  function selected(index) {
    if (index == null || index === "" || !Number.isInteger(+index)) return "";
    const old = legacy[+index];
    if (old) return `<span class="joyn-legacy" style="background:linear-gradient(135deg,${old[1]},${old[2]})">${old[0]}</span>`;
    const name = names[index - first];
    return name ? image("assets/avatars/" + name + ".svg") : "";
  }

  function portrait(record = {}) {
    const photo = record.photoPath || record.photo || "";
    if (/^(https?:\/\/[^\s"'<>]+|data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+)$/i.test(photo))
      return image(String(photo).replaceAll("&", "&amp;"));
    return selected(record.avatarIndex ?? record.av);
  }

  function person(record = {}) {
    const saved = portrait(record);
    if (saved) return saved;
    // Name-only transaction rows use the same fallback as the party list.
    let hash = 0;
    for (const ch of String(record.name || "").trim().toLowerCase())
      hash = (Math.imul(hash, 31) + ch.codePointAt(0)) >>> 0;
    return selected(first + hash % names.indexOf("Boba"));
  }

  return { options, selected, portrait, person };
})();
