export default async function handler(req, res) {
  // POSTリクエスト以外は拒否
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({ fallback: true, reason: 'API_KEY_NOT_SET' });
  }

  try {
    const { mode, title, draftText, rebuttals } = req.body;

    if (!draftText || !draftText.trim()) {
      return res.status(400).json({ error: '文章が空です' });
    }

    const modeContext = {
      report: '大学のレポート・卒業論文を厳格に審査する教授・査読者',
      job: '企業の採用面接官・人事責任者（ESおよび面接の深掘り担当）',
      proposal: 'ビジネスコンテスト審査員・自治体および企業の予算決裁者'
    }[mode] || '論理検証の専門家';

    const prompt = `あなたは「${modeContext}」として、学生が作成した以下の文章をクリティカルに分析してください。
お世辞や過度な褒め言葉は一切不要です。論理の飛躍、根拠の不足、具体性の欠如、反論への弱さを容赦なく指摘してください。

【対象ジャンル】${mode}
【タイトル】${title || '無題'}
【本文】
${draftText}

【ユーザーからの補足・反論メモ】
${rebuttals && rebuttals.length > 0 ? JSON.stringify(rebuttals) : 'まだなし'}

必ず以下のJSON形式のみを出力してください（マークダウンのコードブロック記号は不要、純粋なJSON文字列のみ）。
{
  "score": 0から100の整数（厳しめに採点）,
  "summary": "全体の論理評価の総評（1〜2文で端的に）",
  "critiques": [
    {
      "id": "c1",
      "category": "指摘カテゴリ（例：根拠の欠如、因果関係の飛躍、差別化不足など）",
      "severity": "high または medium",
      "point": "具体的な論理の穴の指摘",
      "question": "本番で突っ込まれる厳しい質問",
      "followUpStatus": "ユーザーの補足メモがあれば、それで穴が塞がったか・さらに追撃すべきかの判定コメント（なければ空文字）"
    }
  ],
  "improvedDraft": "指摘事項とユーザーの補足メモを反映し、論理を補強した完成版ドラフト全文",
  "qaSheet": [
    {
      "q": "想定される厳しい質問",
      "a": "論理的で説得力のある模範回答・切り返し方"
    }
  ]
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error('Gemini API Error:', errText);
      return res.status(200).json({ fallback: true, reason: 'GEMINI_API_ERROR' });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return res.status(200).json({ fallback: true, reason: 'EMPTY_RESPONSE' });
    }

    const parsed = JSON.parse(rawText);
    return res.status(200).json({ fallback: false, result: parsed });
  } catch (error) {
    console.error('Server Error:', error);
    return res.status(200).json({ fallback: true, reason: 'SERVER_EXCEPTION' });
  }
}
