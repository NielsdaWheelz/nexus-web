import { cookies } from "next/headers";
import { parseStep, SIZE_COOKIE, type Step } from "./size";
import { parseRoom, THEME_COOKIE, type AppTheme } from "./room";

export async function readThemeCookie(): Promise<AppTheme> {
  return parseRoom((await cookies()).get(THEME_COOKIE)?.value);
}

export async function readSizeCookie(): Promise<Step> {
  return parseStep((await cookies()).get(SIZE_COOKIE)?.value);
}
