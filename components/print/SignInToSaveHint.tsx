"use client";

import dynamic from "next/dynamic";
import { retryChunkLoad } from "@/lib/retryChunkLoad";

const SignInToSaveHintCard = dynamic(() => retryChunkLoad(() => import("./SignInToSaveHintCard")).then((m) => m.SignInToSaveHintCard), { ssr: false });

/** Few cooks ever see the hint, so its code loads only once it shows. */
export function SignInToSaveHint({ show }: { show: boolean }) {
  return show ? <SignInToSaveHintCard /> : null;
}
