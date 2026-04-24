require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const { Client } = require('@notionhq/client');

const notion = new Client({ auth: process.env.NOTION_TOKEN });
const DATABASE_ID = process.env.NOTION_DATABASE_ID;

function extractText(prop) {
  if (!prop) return '';
  if (prop.type === 'title') return prop.title.map(t => t.plain_text).join('');
  if (prop.type === 'rich_text') return prop.rich_text.map(t => t.plain_text).join('');
  if (prop.type === 'select') return prop.select?.name ?? '';
  if (prop.type === 'url') return prop.url ?? '';
  if (prop.type === 'date') return prop.date?.start ?? '';
  return '';
}

const STATUS_MAP = {
  suggested: 'Suggested',
  tobuild:   'To Build',
  inprog:    'In Progress',
  done:      'Done',
};

const STATUS_REVERSE = Object.fromEntries(
  Object.entries(STATUS_MAP).map(([k, v]) => [v, k])
);

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {

  if (req.method === 'GET') {
    const response = await notion.databases.query({ database_id: DATABASE_ID });
    const cards = response.results.map(page => {
      const p = page.properties;
      const status = extractText(p['Status']);
      return {
        id:          page.id,
        name:        extractText(p['Name']),
        desc:        extractText(p['Description']),
        priority:    extractText(p['Priority']) || 'Low',
        status:      status,
        col:         STATUS_REVERSE[status] ?? 'tobuild',
        projectSpec: extractText(p['Project Spec']),
      };
    });
    return res.status(200).json(cards);
  }

  if (req.method === 'PATCH') {
    const { id, status } = req.body;
    if (!id || !status) return res.status(400).json({ error: 'id and status required' });
    const notionStatus = STATUS_MAP[status] ?? status;
    await notion.pages.update({
      page_id: id,
      properties: {
        Status: { select: { name: notionStatus } },
      },
    });
    return res.status(200).json({ ok: true });
  }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message, stack: err.stack });
  }
};
