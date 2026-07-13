import "@excalidraw/excalidraw/global";
import "@excalidraw/excalidraw/css";

declare global {
  interface Window {
    __EXCALIDRAW_SHA__: string | undefined;
    desktop?: {
      screenshot: (
        mode: "region" | "fullscreen",
        displayIndex?: number,
      ) => Promise<{
        ok: boolean;
        dataURL?: string;
        error?: string;
      }>;
      listDisplays?: () => Promise<
        Array<{ index: number; name: string; width: number; height: number }>
      >;
      onScreenshotShortcut?: (
        cb: (mode: "region" | "fullscreen") => void,
      ) => (() => void) | undefined;
      pickDirectory?: () => Promise<string | null>;
      listNotes?: (
        dirPath: string,
      ) => Promise<
        Array<{
          name: string;
          path: string;
          ext: "excalidraw" | "md";
          mtime: number;
        }>
      >;
      readNote?: (filePath: string) => Promise<string>;
      renameNote?: (
        filePath: string,
        newName: string,
      ) => Promise<{ ok: boolean; error?: string }>;
      deleteNote?: (
        filePath: string,
      ) => Promise<{ ok: boolean; error?: string }>;
      listBoxes?: (dirPath: string) => Promise<Record<string, string[]>>;
      saveBoxes?: (
        dirPath: string,
        boxes: Record<string, string[]>,
      ) => Promise<{ ok: boolean; error?: string }>;
      writeNote?: (
        filePath: string,
        content: string,
      ) => Promise<{ ok: boolean; error?: string }>;
    };
  }
}

export {};
