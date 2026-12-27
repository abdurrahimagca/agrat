import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  devices: "Cihazlar",
  thisDevice: "Bu cihaz",
  otherDevice: "Başka cihaz",
  lastUsed: "Son kullanım: {{date, datetime(dateStyle: medium)}}",
  signOutDevice: "Cihazdan çıkış yap",
  devicesFailed: "Cihazlar yüklenemedi",
  signOutDeviceFailed: "Cihazdan çıkış yapılamadı",

  account: "Hesap",
  changePassword: "Parolayı değiştir",
  replaceKit: "Kurtarma kitini yenile",
  deleteAccount: "Hesabı sil",
  wrongPasswordOrCode: "Parola veya kod yanlış",
} satisfies Translation<typeof en>;
