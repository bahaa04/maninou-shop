const token = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is empty in backend/.env (get it from @BotFather).');
  process.exit(1);
}

type Chat = { id: number; type: string; first_name?: string; last_name?: string; username?: string; title?: string };
const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
const body = (await res.json()) as { ok: boolean; description?: string; result?: { message?: { chat: Chat } }[] };
if (!body.ok) {
  console.error('Telegram refused the token:', body.description);
  process.exit(1);
}

const chats = new Map<number, Chat>();
for (const u of body.result ?? []) if (u.message) chats.set(u.message.chat.id, u.message.chat);
if (!chats.size) {
  console.log('No messages yet. Open the bot in Telegram, press Start (or send /start), then run this again.');
} else {
  for (const c of chats.values()) {
    const who = c.title ?? [c.first_name, c.last_name].filter(Boolean).join(' ');
    console.log(`${c.id}  ${who}${c.username ? ` (@${c.username})` : ''}`);
  }
  console.log(`\nTELEGRAM_CHAT_ID="${[...chats.keys()].join(',')}"`);
}
export {};
