import { NextRequest, NextResponse } from 'next/server';
import { renderStill, selectComposition } from '@remotion/renderer';
import { PostProps } from '@/components/PostTemplate';
import { createTempDir, processImages, processLogo, cleanupTempFiles } from '@/lib/imageUtils';
import { corsHeaders, errorResponse, getBundleLocation, HttpError, parseListingInput, preflight, withRenderSlot } from '@/lib/render';

export const maxDuration = 60;

export function OPTIONS(req: NextRequest) {
  return preflight(req);
}

export async function POST(req: NextRequest) {
  let tempDir: string | null = null;

  try {
    const input = await parseListingInput(req);
    const serveUrl = getBundleLocation();

    const buffer = await withRenderSlot(async () => {
      const temp = createTempDir(serveUrl);
      tempDir = temp.tempDir;

      const { images, errors } = await processImages([input.images[0]], temp.tempDir, temp.publicSubPath);
      if (images.length === 0) {
        throw new HttpError(400, `Resim işlenemedi: ${errors.join('; ')}`);
      }

      const inputProps: PostProps = {
        baslik: input.baslik,
        fiyat: input.fiyat,
        konum: input.konum,
        image1: images[0].url,
        agentName: input.agentName,
        agentLogo: await processLogo(input.agentLogo, temp.tempDir, temp.publicSubPath),
      };

      const composition = await selectComposition({ serveUrl, id: 'InstagramPost', inputProps });
      const { buffer } = await renderStill({
        composition,
        serveUrl,
        inputProps,
        imageFormat: 'jpeg',
        jpegQuality: 90,
      });
      if (!buffer) throw new Error('Render returned no buffer');
      return buffer;
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'image/jpeg',
        'Content-Disposition': 'attachment; filename="instagram-post.jpg"',
      },
    });
  } catch (error) {
    return errorResponse(req, error, 'Resim oluşturulamadı');
  } finally {
    if (tempDir) cleanupTempFiles(tempDir);
  }
}
