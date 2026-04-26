import { Injectable, LoggerService, LogLevel } from '@nestjs/common';
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';

type SupportedLogLevel = Exclude<LogLevel, 'fatal'>;

const LOG_LEVELS: SupportedLogLevel[] = [
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

const LEVEL_PRIORITIES: Record<SupportedLogLevel, number> = {
  error: 0,
  warn: 1,
  log: 2,
  debug: 3,
  verbose: 4,
};

@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly envLogLevel = this.resolveLevel(process.env.LOG_LEVEL);
  private readonly isProduction = process.env.NODE_ENV === 'production';
  private readonly maxFileSizeKb = this.resolveMaxFileSizeKb(
    process.env.LOG_MAX_FILE_SIZE,
  );
  private readonly logDir = join(process.cwd(), 'logs');
  private readonly logFile = join(this.logDir, 'app.log');
  private readonly maxFileSizeBytes = this.maxFileSizeKb * 1024;
  private enabledLevels = new Set<SupportedLogLevel>(
    this.getEnabledLevels(this.envLogLevel),
  );
  private writeQueue: Promise<void> = Promise.resolve();

  log(message: unknown, context?: string): void {
    this.write('log', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.write('error', message, context, trace);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('verbose', message, context);
  }

  setLogLevels(levels: LogLevel[]): void {
    const filteredLevels = levels.filter(
      (level): level is SupportedLogLevel =>
        level !== 'fatal' && LOG_LEVELS.includes(level as SupportedLogLevel),
    );

    if (filteredLevels.length === 0) {
      this.enabledLevels = new Set(this.getEnabledLevels(this.envLogLevel));
      return;
    }

    this.enabledLevels = new Set(filteredLevels);
  }

  private write(
    level: SupportedLogLevel,
    message: unknown,
    context?: string,
    trace?: string,
  ): void {
    if (!this.enabledLevels.has(level)) {
      return;
    }

    const timestamp = new Date().toISOString();
    const output = this.formatOutput(level, message, timestamp, context, trace);
    this.writeToStream(level, output);
    this.enqueueFileWrite(output);
  }

  private formatOutput(
    level: SupportedLogLevel,
    message: unknown,
    timestamp: string,
    context?: string,
    trace?: string,
  ): string {
    const normalizedMessage = this.normalizeMessage(message);

    if (this.isProduction) {
      const payload: Record<string, unknown> = {
        timestamp,
        level,
        context: context ?? 'Application',
        message: normalizedMessage,
      };

      if (trace) {
        payload.trace = trace;
      }

      return this.safeStringify(payload);
    }

    const renderedMessage =
      typeof normalizedMessage === 'string'
        ? normalizedMessage
        : this.safeStringify(normalizedMessage);
    const contextLabel = context ? `[${context}] ` : '';
    const baseLine = `[${timestamp}] ${level.toUpperCase()} ${contextLabel}${renderedMessage}`;

    if (!trace) {
      return baseLine;
    }

    return `${baseLine}\n${trace}`;
  }

  private normalizeMessage(message: unknown): unknown {
    if (typeof message === 'string') {
      return message;
    }

    if (message instanceof Error) {
      return message.message;
    }

    return message;
  }

  private writeToStream(level: SupportedLogLevel, output: string): void {
    const line = `${output}\n`;

    if (level === 'error') {
      process.stderr.write(line);
      return;
    }

    process.stdout.write(line);
  }

  private enqueueFileWrite(output: string): void {
    this.writeQueue = this.writeQueue
      .then(() => this.writeToFile(output))
      .catch((fileError) => {
        const fallbackLog =
          fileError instanceof Error
            ? fileError.stack ?? fileError.message
            : String(fileError);
        process.stderr.write(
          `[${new Date().toISOString()}] ERROR [AppLoggerService] File write failed: ${fallbackLog}\n`,
        );
      });
  }

  private async writeToFile(output: string): Promise<void> {
    const line = `${output}\n`;
    await mkdir(this.logDir, { recursive: true });

    const lineSize = Buffer.byteLength(line, 'utf-8');

    try {
      const fileStats = await stat(this.logFile);
      if (fileStats.size + lineSize > this.maxFileSizeBytes) {
        const timestampSuffix = new Date()
          .toISOString()
          .replace(/[:.]/g, '-')
          .replace('Z', '');
        const rotatedFilePath = join(this.logDir, `app-${timestampSuffix}.log`);
        await rename(this.logFile, rotatedFilePath);
      }
    } catch {
      // The log file does not exist yet. A new one will be created on append.
    }

    await appendFile(this.logFile, line, 'utf-8');
  }

  private resolveLevel(levelValue: string | undefined): SupportedLogLevel {
    if (!levelValue) {
      return 'log';
    }

    const normalizedLevel = levelValue.toLowerCase();
    if (LOG_LEVELS.includes(normalizedLevel as SupportedLogLevel)) {
      return normalizedLevel as SupportedLogLevel;
    }

    return 'log';
  }

  private resolveMaxFileSizeKb(maxSizeValue: string | undefined): number {
    if (!maxSizeValue) {
      return 1024;
    }

    const parsedSize = Number(maxSizeValue);
    if (!Number.isFinite(parsedSize) || parsedSize <= 0) {
      return 1024;
    }

    return Math.floor(parsedSize);
  }

  private getEnabledLevels(minLevel: SupportedLogLevel): SupportedLogLevel[] {
    const minPriority = LEVEL_PRIORITIES[minLevel];
    return LOG_LEVELS.filter(
      (level) => LEVEL_PRIORITIES[level] <= minPriority,
    );
  }

  private safeStringify(value: unknown): string {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Unserializable message]';
    }
  }
}
