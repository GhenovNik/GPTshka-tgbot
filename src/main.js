import "dotenv/config";
import { Telegraf, session } from "telegraf";
import { message } from "telegraf/filters";
import { code } from "telegraf/format";
import { randomUUID } from "crypto";
import config from "config";
import { ogg } from "./ogg.js";
import { openai } from "./openai.js";
import { removeFile } from "./utils.js";

const MAX_MESSAGES = 20;

const newSession = () => ({ messages: [] });

const bot = new Telegraf(config.get("TELEGRAM_TOKEN"));

bot.use(session());

bot.command("new", async (ctx) => {
  ctx.session = newSession();
  await ctx.reply(code("Новый диалог"));
});

bot.command("start", async (ctx) => {
  ctx.session = newSession();
  await ctx.reply(code("Привет! Жду твоего голосового или текстового сообщения"));
});

bot.on(message("voice"), async (ctx) => {
  ctx.session ??= newSession();
  let mp3Path;
  try {
    await ctx.reply(code("Я тебя услышал, дай подумать..."));
    const link = await ctx.telegram.getFileLink(ctx.message.voice.file_id);
    const fileId = randomUUID();
    const oggPath = await ogg.create(link.href, fileId);
    mp3Path = await ogg.toMp3(oggPath, fileId);

    const text = await openai.transcription(mp3Path);
    await removeFile(mp3Path);
    mp3Path = null;
    await ctx.reply(code(`Значит ты говоришь: ${text}`));

    ctx.session.messages.push({ role: openai.roles.USER, content: text });
    if (ctx.session.messages.length > MAX_MESSAGES) {
      ctx.session.messages = ctx.session.messages.slice(-MAX_MESSAGES);
    }

    const response = await openai.chat(ctx.session.messages);
    ctx.session.messages.push({ role: openai.roles.ASSISTANT, content: response.content });
    await ctx.reply(response.content);
  } catch (e) {
    console.error("Error while processing voice message:", e.message);
    if (mp3Path) await removeFile(mp3Path);
    await ctx.reply(code("Произошла ошибка при обработке голосового сообщения."));
  }
});

bot.on(message("text"), async (ctx) => {
  ctx.session ??= newSession();
  try {
    await ctx.reply(code("Хмм..., жди ответ"));

    ctx.session.messages.push({ role: openai.roles.USER, content: ctx.message.text });
    if (ctx.session.messages.length > MAX_MESSAGES) {
      ctx.session.messages = ctx.session.messages.slice(-MAX_MESSAGES);
    }

    const response = await openai.chat(ctx.session.messages);
    ctx.session.messages.push({ role: openai.roles.ASSISTANT, content: response.content });
    await ctx.reply(response.content);
  } catch (e) {
    console.error("Error while processing text message:", e.message);
    await ctx.reply(code("Произошла ошибка при обработке текстового сообщения."));
  }
});

bot.launch().catch((err) => {
  console.error("Failed to launch bot:", err.message);
  process.exit(1);
});

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
