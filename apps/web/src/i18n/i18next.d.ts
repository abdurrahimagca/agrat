import "i18next";
import type { resources } from "./resources";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "shared";
    fallbackNS: "shared";
    resources: (typeof resources)["en"];
  }
}
