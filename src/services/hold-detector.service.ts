import { inject, Injectable } from '@angular/core';

import { DetectedHold } from '../models';

import {
  calibrateHoldsVisually,
  computeLetterbox,
  decodeYoloHoldsOutput,
  PixelBuffer,
  YOLO_HOLDS_INPUT_SIZE,
} from '../utils';

import { IS_BROWSER } from '../app/is-browser';

export type HoldDetectionStage =
  'loading-model' | 'preprocessing' | 'inferring' | 'postprocessing';

export interface HoldDetectionOptions {
  confThreshold?: number;
  iouThreshold?: number;
  maxDetections?: number;
  modelUrl?: string;
  onProgress?: (stage: HoldDetectionStage) => void;
}

type OrtModule = typeof import('onnxruntime-web');
type OrtSession = import('onnxruntime-web').InferenceSession;

@Injectable({
  providedIn: 'root',
})
export class HoldDetectorService {
  private readonly isBrowser = inject(IS_BROWSER);

  private ortModulePromise: Promise<OrtModule> | null = null;
  private readonly sessions = new Map<string, Promise<OrtSession>>();

  readonly defaultModelUrl = '/models/holds-yolov8n.onnx';

  private async getOrt(): Promise<OrtModule> {
    if (!this.ortModulePromise) {
      this.ortModulePromise = import('onnxruntime-web').then((ort) => {
        ort.env.wasm.wasmPaths = '/assets/ort/';
        ort.env.wasm.numThreads = 1;
        return ort;
      });
    }
    return this.ortModulePromise;
  }

  private async getSession(modelUrl: string): Promise<OrtSession> {
    const existing = this.sessions.get(modelUrl);
    if (existing) {
      return existing;
    }
    const promise = (async () => {
      const ort = await this.getOrt();
      return ort.InferenceSession.create(modelUrl, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })();
    this.sessions.set(modelUrl, promise);
    try {
      return await promise;
    } catch (err) {
      this.sessions.delete(modelUrl);
      throw err;
    }
  }

  private async loadImageElement(imageUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = imageUrl;
    });
  }

  private preprocessToTensorData(
    img: HTMLImageElement,
    inputSize: number,
  ): Float32Array {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const { padX, padY, scaledW, scaledH } = computeLetterbox(
      srcW,
      srcH,
      inputSize,
    );

    const canvas = document.createElement('canvas');
    canvas.width = inputSize;
    canvas.height = inputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context');
    }

    // Ultralytics YOLOv8 letterbox grey background (114, 114, 114)
    ctx.fillStyle = 'rgb(114, 114, 114)';
    ctx.fillRect(0, 0, inputSize, inputSize);
    ctx.drawImage(img, padX, padY, scaledW, scaledH);

    const { data } = ctx.getImageData(0, 0, inputSize, inputSize);
    const totalPixels = inputSize * inputSize;
    const tensorData = new Float32Array(3 * totalPixels);
    const rOffset = 0;
    const gOffset = totalPixels;
    const bOffset = totalPixels * 2;
    const inv255 = 1 / 255;

    for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
      tensorData[rOffset + i] = data[p] * inv255;
      tensorData[gOffset + i] = data[p + 1] * inv255;
      tensorData[bOffset + i] = data[p + 2] * inv255;
    }
    return tensorData;
  }

  private extractAnalysisPixels(
    img: HTMLImageElement,
    maxWidth = 1024,
  ): PixelBuffer | null {
    try {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (srcW < 16 || srcH < 16) return null;

      const scale = Math.min(1, maxWidth / srcW);
      const width = Math.max(16, Math.round(srcW * scale));
      const height = Math.max(16, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.drawImage(img, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      return { data, width, height };
    } catch {
      return null;
    }
  }

  async detectFromImageUrl(
    imageUrl: string,
    options: HoldDetectionOptions = {},
  ): Promise<DetectedHold[]> {
    if (!this.isBrowser) return [];

    const modelUrl = options.modelUrl ?? this.defaultModelUrl;
    options.onProgress?.('loading-model');
    const [ort, session, img] = await Promise.all([
      this.getOrt(),
      this.getSession(modelUrl),
      this.loadImageElement(imageUrl),
    ]);

    const inputName = session.inputNames[0] ?? 'images';
    const inputSize = YOLO_HOLDS_INPUT_SIZE;

    options.onProgress?.('preprocessing');
    const tensorData = this.preprocessToTensorData(img, inputSize);
    const inputTensor = new ort.Tensor('float32', tensorData, [
      1,
      3,
      inputSize,
      inputSize,
    ]);

    options.onProgress?.('inferring');
    const outputs = await session.run({ [inputName]: inputTensor });
    const outputName = session.outputNames[0] ?? 'output0';
    const outputTensor = outputs[outputName];
    if (!outputTensor) {
      throw new Error('YOLO model produced no output tensor');
    }

    options.onProgress?.('postprocessing');
    const dims = outputTensor.dims;
    const numPredictions = dims[2] ?? Math.floor(outputTensor.data.length / 5);
    const floatData = outputTensor.data as Float32Array;

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    const detected = decodeYoloHoldsOutput(floatData, numPredictions, {
      srcWidth,
      srcHeight,
      inputSize,
      confThreshold: options.confThreshold ?? 0.25,
      iouThreshold: options.iouThreshold ?? 0.45,
      maxDetections: options.maxDetections ?? 600,
    });

    const analysisPixels = this.extractAnalysisPixels(img);
    const aspect = srcWidth / Math.max(1, srcHeight);
    return calibrateHoldsVisually(detected, analysisPixels, aspect);
  }
}
