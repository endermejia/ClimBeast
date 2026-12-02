import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';
import { AppErrorHandler } from './app-error-handler';
import { ErrorLogService } from './error-log.service';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let mockErrorLog: { logError: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockErrorLog = { logError: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AppErrorHandler,
        { provide: IS_BROWSER, useValue: false },
        { provide: ErrorLogService, useValue: mockErrorLog },
      ],
    });
    handler = TestBed.inject(AppErrorHandler);
  });

  it('ignores cross-origin Script error. noise', () => {
    handler.handleError(new Error('Script error.'));
    handler.handleError('Script error');
    expect(mockErrorLog.logError).not.toHaveBeenCalled();
  });

  it('ignores Firefox iOS and crypto wallet extension injected errors', () => {
    handler.handleError(
      new Error(
        "undefined is not an object (evaluating 'window.__firefox__.reader')",
      ),
    );
    handler.handleError(new Error("Can't find variable: __firefox__"));
    handler.handleError(
      new Error(
        "undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')",
      ),
    );
    expect(mockErrorLog.logError).not.toHaveBeenCalled();
  });

  it('treats NG0750 @defer load errors as chunk-loading warnings', () => {
    handler.handleError(new Error('NG0750'));
    expect(mockErrorLog.logError).toHaveBeenCalledWith(
      expect.any(Error),
      'warning',
      'AppErrorHandler',
    );
  });

  it('still logs real application errors as critical', () => {
    const err = new Error('Unexpected runtime bug');
    handler.handleError(err);
    expect(mockErrorLog.logError).toHaveBeenCalledWith(
      err,
      'critical',
      'AppErrorHandler',
    );
  });
});
