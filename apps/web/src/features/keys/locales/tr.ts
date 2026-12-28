import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  // Only plain letters are allowed, so say which.
  username: "a-z harfleri, rakam ve alt çizgiyle 3-32 karakter kullanın",
  passwordTooShort: "En az 12 karakter kullanın",
  guessable: "Tahmin etmesi çok kolay",
  question: "En fazla 256 karakterlik bir soru yazın",
  answer: "Birbiriyle ilgisiz, toplamı en az 20 karakter olan sözcükler kullanın",
  recoveryKey: "Kurtarma anahtarını kontrol edin",
  kit: "Bu bir kurtarma kiti değil",
  wrongPassword: "Parola yanlış",
  codeExpired: "İşlem uzun sürdüğü için kodun süresi doldu. Yeni bir kod girin",
} satisfies Translation<typeof en>;
