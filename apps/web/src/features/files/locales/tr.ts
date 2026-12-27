import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  files: "Dosyalar",
  new: "Yeni",
  note: "Not",
  folder: "Klasör",
  upload: "Yükle",
  name: "Ad",
  location: "Konum",
  create: "Oluştur",

  draw: "Çiz",
  appearance: "Görünüm",
  paperAuto: "Oto",
  paperWhite: "Beyaz",
  paperSepia: "Sepya",
  paperBlack: "Siyah",
  more: "Diğer",
  closeFile: "Dosyayı kapat",
  quoteSource: "{{title}}, sayfa {{page}}",

  connecting: "Bağlanıyor…",
  connected: "Bağlı",
  offline: "Çevrimdışı",
} satisfies Translation<typeof en>;
