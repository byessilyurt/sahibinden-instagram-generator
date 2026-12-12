import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { TEMP_DIR_PATTERN, TEMP_FILE_PATTERN, TEMP_ROOT } from '@/lib/imageUtils';

// Serves render inputs to the local Remotion Chromium. Names are strict
// patterns (random 16-hex dir), so nothing outside TEMP_ROOT is reachable.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await params;
  if (segments.length !== 2 || !TEMP_DIR_PATTERN.test(segments[0]) || !TEMP_FILE_PATTERN.test(segments[1])) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
  }

  try {
    const buffer = await fs.promises.readFile(path.join(TEMP_ROOT, segments[0], segments[1]));
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
}
