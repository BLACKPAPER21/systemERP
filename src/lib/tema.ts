/** Kunci localStorage pilihan tema: "gelap" | "terang" (kosong = ikuti sistem). */
export const KUNCI_TEMA = "systemerp-tema";

/* Dijalankan inline di <head> sebelum halaman tampil, agar mode gelap tidak
 * berkedip putih saat dimuat. Harus tetap ES5 kecil dan tanpa dependensi. */
export const SKRIP_TEMA = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  KUNCI_TEMA,
)});if(t==="gelap"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}})()`;
