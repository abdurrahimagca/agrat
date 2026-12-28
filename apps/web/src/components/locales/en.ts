export default {
  back: "Back",
  continue: "Continue",
  language: "Language",

  username: "Username",
  password: "Password",
  newPassword: "New password",
  code: "Authenticator code",
  digit: "Digit {{number}} of {{total}}",
  show: "Show {{label, lowercase}}",
  hide: "Hide {{label, lowercase}}",
  suggestPassphrase: "Suggest a passphrase",

  required: "Required",
  tooShort: "Use at least {{length}} characters",
  codeIncomplete: "Enter all 6 digits",

  noWebAssembly: "This browser blocks WebAssembly here, so this will be slow and files won't open. Allow JavaScript JIT in this site's settings, then reload.",
  somethingWrong: "Something went wrong",
  serverUnreachable: "Can't reach the server",
  tooManyTries: "Too many tries, try again later",
} as const;
