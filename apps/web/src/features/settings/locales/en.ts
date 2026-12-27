export default {
  devices: "Devices",
  thisDevice: "This device",
  otherDevice: "Other device",
  // Not named after a date option like "day", or i18next passes it on as one.
  lastUsed: "Last used {{date, datetime(dateStyle: medium)}}",
  signOutDevice: "Sign out device",
  devicesFailed: "Couldn't load devices",
  signOutDeviceFailed: "Couldn't sign it out",

  account: "Account",
  changePassword: "Change password",
  replaceKit: "Replace recovery kit",
  deleteAccount: "Delete account",
  wrongPasswordOrCode: "Wrong password or code",
} as const;
