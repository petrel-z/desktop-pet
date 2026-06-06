export type BuildStatus = {
  status: number;
  message?: string;
};

export type SpawnStatus = {
  status: number | null;
  error?: Error;
};

export function cliOutputName(platform = process.platform): string {
  return platform === "win32" ? "desktop-pet-hook.exe" : "desktop-pet-hook";
}

export function resolveBuildStatus(
  result: SpawnStatus,
  outputPath: string,
  exists: (path: string) => boolean
): BuildStatus {
  if (result.status === 0) {
    return { status: 0 };
  }

  if (isMissingGo(result.error)) {
    if (exists(outputPath)) {
      return {
        status: 0,
        message: `Go is not installed; reusing existing CLI at ${outputPath}`
      };
    }

    return {
      status: 1,
      message: `Go is not installed and no existing CLI was found at ${outputPath}. Install Go or provide a prebuilt CLI before running dev.`
    };
  }

  return { status: result.status ?? 1 };
}

function isMissingGo(error: Error | undefined): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}
