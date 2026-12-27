import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  noteName: "Not adı",
  selection: "Seçim",
  insert: "Ekle",
  format: "Diğer biçimler",
  done: "Tamamlandı",

  bold: "Kalın",
  italic: "İtalik",
  highlight: "Vurgula",
  code: "Kod",

  text: "Metin",
  heading: "Başlık",
  subheading: "Küçük başlık",
  bullet: "Liste",
  number: "Numaralı liste",
  task: "Yapılacak",
  divider: "Ayırıcı",
} satisfies Translation<typeof en>;
