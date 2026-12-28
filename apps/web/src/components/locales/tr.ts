import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  back: "Geri",
  continue: "Devam et",
  language: "Dil",

  username: "Kullanıcı adı",
  password: "Parola",
  newPassword: "Yeni parola",
  code: "Doğrulama kodu",
  digit: "{{total}} haneden {{number}}.",
  show: "{{label}} alanını göster",
  hide: "{{label}} alanını gizle",
  suggestPassphrase: "Sözcük dizisi öner",

  required: "Zorunlu",
  tooShort: "En az {{length}} karakter kullanın",
  codeIncomplete: "6 rakamın hepsini girin",

  noWebAssembly: "Bu tarayıcı burada WebAssembly'yi engelliyor. İşlemler yavaş olur ve dosyalar açılmaz. Bu sitenin ayarlarından JavaScript JIT'e izin verip sayfayı yenileyin.",
  somethingWrong: "Bir sorun oluştu",
  serverUnreachable: "Sunucuya ulaşılamıyor",
  tooManyTries: "Çok fazla deneme yapıldı, daha sonra tekrar deneyin",
} satisfies Translation<typeof en>;
