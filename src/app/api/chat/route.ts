import { NextRequest, NextResponse } from 'next/server';
import { Perplexity } from '@perplexity-ai/perplexity_ai';
import https from 'https';

const httpsAgent = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,  // 30 seconds
    maxSockets: 50,         // Max connections per host
    maxFreeSockets: 10,     // Max idle connections per host
    timeout: 60000          // Socket timeout
});

const pplx = new Perplexity({
    maxRetries: 3,
    timeout: 30000,
    apiKey: process.env.PERPLEXITY_API_KEY,
});

// Mapping model sederhana ke nama Perplexity
const modelMap: Record<string, string> = {
  'sonar': 'sonar',
  'sonar-pro': 'sonar-pro',
  'sonar-reasoning': 'sonar-reasoning',
};

export async function POST(request: NextRequest) {
  try {
    const { message, model = 'sonar' } = await request.json();
    if (!message) {
      return NextResponse.json({ error: 'Pesan tidak valid' }, { status: 400 });
    }

    const fullModel = modelMap[model] || modelMap['sonar'];

    const completion = await pplx.chat.completions.create({
      model: fullModel,
      messages: [
        { role: 'system', content: 'You are an expert and a helpful assistant.' },
        { role: 'user', content: message },
      ],
      stream: true, // Aktifkan streaming
    });

    // Buat ReadableStream untuk memproses chunk
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of completion) {
            // Parse chunk untuk delta content (format SSE Perplexity/OpenAI)
            const delta = chunk.choices[0]?.delta?.content || '';
            if (delta) {
              // Kirim sebagai SSE event
              controller.enqueue(
                new TextEncoder().encode(`data: ${JSON.stringify({ delta })}\n\n`)
              );
            }

            // Periksa jika stream selesai
            if (chunk.choices[0]?.finish_reason) {
              controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
              break;
            }
          }
        } catch (error) {
          console.error('Error selama streaming:', error);
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify({ error: 'Streaming gagal' })}\n\n`)
          );
        } finally {
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*', // Sesuaikan untuk produksi
      },
    });
  } catch (error) {
    console.error('Error Perplexity API:', error);
    return NextResponse.json(
      { error: 'Gagal memproses permintaan. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}