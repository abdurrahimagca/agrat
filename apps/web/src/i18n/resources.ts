import appEn from "@/app/locales/en";
import appTr from "@/app/locales/tr";
import sharedEn from "@/components/locales/en";
import sharedTr from "@/components/locales/tr";
import authEn from "@/features/auth/locales/en";
import authTr from "@/features/auth/locales/tr";
import filesEn from "@/features/files/locales/en";
import filesTr from "@/features/files/locales/tr";
import keysEn from "@/features/keys/locales/en";
import keysTr from "@/features/keys/locales/tr";
import notesEn from "@/features/notes/locales/en";
import notesTr from "@/features/notes/locales/tr";
import readerEn from "@/features/reader/locales/en";
import readerTr from "@/features/reader/locales/tr";
import settingsEn from "@/features/settings/locales/en";
import settingsTr from "@/features/settings/locales/tr";

export const languages = { en: "English", tr: "Türkçe" };
export type Language = keyof typeof languages;

const en = {
  app: appEn,
  shared: sharedEn,
  auth: authEn,
  files: filesEn,
  keys: keysEn,
  notes: notesEn,
  reader: readerEn,
  settings: settingsEn,
};

const tr: Record<keyof typeof en, Record<string, string>> = {
  app: appTr,
  shared: sharedTr,
  auth: authTr,
  files: filesTr,
  keys: keysTr,
  notes: notesTr,
  reader: readerTr,
  settings: settingsTr,
};

export const resources = { en, tr } satisfies Record<Language, object>;
