"use client";

// Menyimpan pilihan karakter ke slot debat lalu pindah ke arena.
export default function PickButton({ slug, name }) {
  function pick(slot) {
    try {
      const raw = localStorage.getItem("txd_vs_debate") || "{}";
      const state = JSON.parse(raw);
      state[slot] = slug;
      localStorage.setItem("txd_vs_debate", JSON.stringify(state));
    } catch { /* localStorage ditolak — lanjut tanpa prefill */ }
    window.location.href = "/versus/debate";
  }
  return (
    <div className="vs-pick">
      <button className="vs-cta" onClick={() => pick("a")}>Jadikan Petarung A</button>
      <button className="vs-cta ghost" onClick={() => pick("b")}>Jadikan Petarung B</button>
    </div>
  );
}
