import { corsHeaders } from '../_shared/cors.ts';
import { FORCED_SYSTEM_PROMPT } from '../_shared/system-prompt.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, systemPrompt, instructions, fileContexts } = await req.json();

    const baseUrl = Deno.env.get('ONSPACE_AI_BASE_URL');
    const apiKey = Deno.env.get('ONSPACE_AI_API_KEY');

    if (!baseUrl || !apiKey) {
      throw new Error('Missing OnSpace AI configuration');
    }

    const fileSection = fileContexts && fileContexts.length > 0
      ? '\n\n[첨부 파일 내용 - 절대 참조 규칙]\n' +
        '수정본(revised/updated)으로 표시된 파일은 동일 주제의 다른 파일보다 반드시 최우선으로 해석하고 적용한다. ' +
        '수정본이 있을 경우 이전 버전 내용보다 수정본 내용이 항상 우선이다.\n\n' +
        fileContexts.map((f: { name: string; content: string; isRevised?: boolean }) => {
          const label = f.isRevised ? `[수정본 - 최우선 적용] ${f.name}` : `--- ${f.name} ---`;
          return `${label}\n${f.content}`;
        }).join('\n\n')
      : '';

    const systemContent = [
      FORCED_SYSTEM_PROMPT,
      systemPrompt || '',
      instructions ? `\n\n추가 지침:\n${instructions}` : '',
      fileSection,
    ].filter(Boolean).join('\n\n');

    const chatMessages = [
      { role: 'system', content: systemContent },
      ...(messages || []),
    ];

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: chatMessages,
        stream: true,
        max_tokens: 8192,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OnSpace AI API error: ${error}`);
    }

    return new Response(response.body, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Chat stream error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
