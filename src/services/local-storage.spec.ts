import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { describe, it, expect, beforeEach, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';

import { LocalStorage } from './local-storage';

describe('LocalStorage', () => {
  let service: LocalStorage;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        LocalStorage,
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
      ],
    });
    service = TestBed.inject(LocalStorage);
  });

  function quotaError(): Error {
    const error = new Error('quota exceeded');
    error.name = 'QuotaExceededError';
    return error;
  }

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should set and get item', () => {
    service.setItem('test-key', 'test-value');
    expect(service.getItem('test-key')).toBe('test-value');
  });

  it('should return null for nonexistent key', () => {
    expect(service.getItem('nonexistent')).toBeNull();
  });

  it('should remove item', () => {
    service.setItem('to-delete', 'value');
    service.removeItem('to-delete');
    expect(service.getItem('to-delete')).toBeNull();
  });

  it('should clear all items', () => {
    service.setItem('key1', 'value1');
    service.setItem('key2', 'value2');
    service.clear();
    expect(service.getItem('key1')).toBeNull();
    expect(service.getItem('key2')).toBeNull();
  });

  it('should keep reading persisted data even when a write fails', () => {
    localStorage.setItem('sb-test-auth-token', 'session');

    const spy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw quotaError();
      });

    try {
      service.setItem('lw_cookie_consent_v1', '{}');
      expect(service.getItem('sb-test-auth-token')).toBe('session');
    } finally {
      spy.mockRestore();
    }
  });

  it('should evict the oldest cached entries and retry on quota errors', () => {
    localStorage.setItem('cached_old', 'old');
    localStorage.setItem('cached_old_ts', '1');
    localStorage.setItem('cached_new', 'new');
    localStorage.setItem('cached_new_ts', String(Date.now()));
    localStorage.setItem('sb-test-auth-token', 'old-session');

    const original = Storage.prototype.setItem;
    let failed = false;
    const spy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ): void {
        if (key === 'sb-test-auth-token' && !failed) {
          failed = true;
          throw quotaError();
        }
        original.call(this, key, value);
      });

    try {
      service.setItem('sb-test-auth-token', 'new-session');
    } finally {
      spy.mockRestore();
    }

    expect(localStorage.getItem('sb-test-auth-token')).toBe('new-session');
    expect(localStorage.getItem('cached_old')).toBeNull();
    expect(localStorage.getItem('cached_new')).toBe('new');
  });

  it('should return the newest value when persistence is impossible', () => {
    localStorage.setItem('key', 'old');

    const spy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw quotaError();
      });

    try {
      service.setItem('key', 'new');
    } finally {
      spy.mockRestore();
    }

    expect(service.getItem('key')).toBe('new');
  });
});
