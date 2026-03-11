import ffmpeg from "fluent-ffmpeg";
import installer from "@ffmpeg-installer/ffmpeg";
import { createWriteStream } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import { removeFile } from "./utils.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

class OggConverter {
  constructor() {
    ffmpeg.setFfmpegPath(installer.path);
  }

  toMp3(input, output) {
    const outputPath = resolve(dirname(input), `${output}.mp3`);
    return new Promise((resolve, reject) => {
      ffmpeg(input)
        .inputOptions("-t 30")
        .output(outputPath)
        .on("end", () => {
          removeFile(input);
          resolve(outputPath);
        })
        .on("error", async (err) => {
          await removeFile(input);
          reject(new Error(`FFmpeg conversion failed: ${err.message}`));
        })
        .run();
    });
  }

  async create(url, filename) {
    const oggPath = resolve(__dirname, "../voices", `${filename}.ogg`);
    const response = await axios({
      method: "get",
      url,
      responseType: "stream",
      timeout: 30000,
    });
    return new Promise((resolve, reject) => {
      const stream = createWriteStream(oggPath);
      response.data.pipe(stream);
      stream.on("finish", () => resolve(oggPath));
      stream.on("error", (err) => {
        removeFile(oggPath);
        reject(new Error(`Failed to write audio file: ${err.message}`));
      });
      response.data.on("error", (err) => {
        removeFile(oggPath);
        reject(new Error(`Failed to download audio: ${err.message}`));
      });
    });
  }
}

export const ogg = new OggConverter();
