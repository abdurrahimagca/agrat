import type { Translation } from "@/i18n/translation";
import type en from "./en";

export default {
  lock: "Kilitle",
  unlock: "Kilidi aç",
  unlockFiles: "Dosyaların kilidini aç",
  signIn: "Giriş yap",
  signOut: "Çıkış yap",
  createAccount: "Hesap oluştur",
  invite: "Davet kodu",

  authenticator: "Doğrulama",
  setupKey: "Kurulum anahtarı",
  copySetupKey: "Kurulum anahtarını kopyala",
  copied: "Kopyalandı",
  openAuthenticator: "Doğrulama uygulamasında aç",

  recovery: "Kurtarma",
  recoverAccount: "Hesabı kurtar",
  recoveryKit: "Kurtarma kiti",
  recoveryKey: "Kurtarma anahtarı",
  secretQuestion: "Gizli soru",
  secretAnswer: "Gizli yanıt",
  saveKit: "Kiti kaydet",
  printKit: "Kiti yazdır",
  kitFile: "Kit dosyası",
  openKitFile: "Kit dosyasını aç",

  sameAsPassword: "Parolanızdan farklı bir yanıt kullanın",
  wrongSignIn: "Kullanıcı adı, parola veya kod yanlış",
  wrongInvite: "Davet kodu yanlış, kullanılmış veya süresi dolmuş",
  usernameTaken: "Bu kullanıcı adı alınmış",
  wrongEnrollmentCode: "Kod yanlış veya 15 dakikadan fazla geçti",
  wrongRecovery: "Kullanıcı adı, kurtarma anahtarı veya yanıt yanlış",
  cookieBlocked: "Bu tarayıcı giriş çerezini engelledi",
  signInAgain: "Önce çıkış yapıp yeniden giriş yapın",
  signOutFailed: "Çıkış yapılamadı",
} satisfies Translation<typeof en>;
