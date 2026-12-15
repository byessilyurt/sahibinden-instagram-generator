import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { StoryProps } from '@/components/StoryTemplate';
import { createTempDir, processImages, processLogo, cleanupTempFiles } from '@/lib/imageUtils';
import { corsHeaders, errorResponse, getBundleLocation, HttpError, parseListingInput, preflight, withRenderSlot } from '@/lib/render';

export const maxDuration = 300;

export function OPTIONS(req: NextRequest) {
  return preflight(req);
}

export async function POST(req: NextRequest) {
  let tempDir: string | null = null;

  try {
    const input = await parseListingInput(req);
    const serveUrl = getBundleLocation();

    const videoBuffer = await withRenderSlot(async () => {
      const temp = createTempDir(serveUrl);
      tempDir = temp.tempDir;

      const { images, errors } = await processImages(input.images, temp.tempDir, temp.publicSubPath);
      if (images.length === 0) {
        throw new HttpError(400, `Resimler işlenemedi: ${errors.join('; ')}`);
      }
      if (errors.length > 0) console.warn('Skipped images:', errors);

      const inputProps: StoryProps = {
        baslik: input.baslik,
        fiyat: input.fiyat,
        konum: input.konum,
        images: images.map((img) => img.url),
        imageOrientations: images.map((img) => img.isLandscape),
        agentName: input.agentName,
        agentPhone: input.agentPhone,
        agentLogo: await processLogo(input.agentLogo, temp.tempDir, temp.publicSubPath),
      };

      const composition = await selectComposition({ serveUrl, id: 'InstagramStory', inputProps });
      const outputLocation = path.join(temp.tempDir, 'story.mp4');

      // Low concurrency and moderate quality keep memory within small instances.
      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation,
        inputProps,
        concurrency: 1,
        crf: 23,
        jpegQuality: 80,
      });

      return fs.promises.readFile(outputLocation);
    });

    return new NextResponse(new Uint8Array(videoBuffer), {
      status: 200,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'video/mp4',
        'Content-Disposition': 'attachment; filename="instagram-story.mp4"',
        'Content-Length': videoBuffer.length.toString(),
      },
    });
  } catch (error) {
    return errorResponse(req, error, 'Video oluşturulamadı');
  } finally {
    if (tempDir) cleanupTempFiles(tempDir);
  }
}
