import { Writable } from 'node:stream';
import Logger from '@alembic/core/logging';

/**
 * Core 在没有输出通道时会直接静默。为独立的真实 Winston 实例接入只消费、不落盘的流，
 * 然后开启事件分发，保证目标消息确实抵达抛错的观察者。测试结束恢复原单例及其配置。
 */
export function installThrowingLogObserver(message: string) {
  const prior = Logger.instance;
  Logger.instance = null;
  const logger = Logger.getInstance({ console: false });
  const sink = new Writable({
    objectMode: true,
    write(_entry, _encoding, done) {
      done();
    },
  });
  logger.pipe(sink);
  logger.silent = false;
  let calls = 0;
  const callback = (entry: { message?: unknown }) => {
    if (entry.message === message) {
      calls++;
      throw new Error('observer fixture failure');
    }
  };
  logger.on('data', callback);
  return {
    get calls() {
      return calls;
    },
    restore() {
      logger.removeListener('data', callback);
      logger.unpipe(sink);
      sink.destroy();
      logger.destroy();
      Logger.instance = prior;
    },
  };
}
