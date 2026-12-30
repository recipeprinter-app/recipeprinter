/**
 * What the split button's main half does: the last of Print, PDF, PNG and JPG
 * this browser used (lib/printPrimaryAction), read after mount so the server's
 * Print and the first client render agree. Out of the print page in A-3,
 * called where its effect ran.
 *
 * A job from the PDF landing page opens on PDF instead (lib/arrival.ts).
 * Pressing it isn't a choice, so it isn't remembered; picking anything else is.
 */
import { useEffect, useState } from "react";
import { releaseArrival, useArrivedForPdf } from "@/lib/arrival";
import { readPrintPrimaryAction, rememberPrintPrimaryAction, type PrintPrimaryAction } from "@/lib/printPrimaryAction";

export function usePrintPrimary(projectId: string | undefined) {
  const [storedPrintPrimary, setStoredPrintPrimary] = useState<PrintPrimaryAction>("print");
  const arrivedForPdf = useArrivedForPdf(projectId);
  useEffect(() => {
    setStoredPrintPrimary(readPrintPrimaryAction());
  }, []);
  function choosePrintPrimary(action: PrintPrimaryAction) {
    if (arrivedForPdf) {
      if (action === "pdf") return;
      releaseArrival();
    }
    rememberPrintPrimaryAction(action);
    setStoredPrintPrimary(action);
  }

  return { storedPrintPrimary: arrivedForPdf ? "pdf" : storedPrintPrimary, choosePrintPrimary };
}
