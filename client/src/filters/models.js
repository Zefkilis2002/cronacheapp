// Ogni repository è fissato a un commit: un aggiornamento dell’autore non cambia i pesi
// scaricati. Le firme SHA-256 verificano comunque i byte ricevuti.
const revisions = {
  'wonfy/BiRefNet_lite-ONNX-webgpu': 'c40eaa22fb1af9edcf75c7b79d25ed8a8e901140',
  'Ko033/isnet-general-use-onnx': '5349b617911fd60c619b52f32e2b593517b78df3',
  'Xenova/slimsam-77-uniform': '5850ab45f587c112167512ffef949107115e26a0',
  'Xenova/swin2SR-lightweight-x2-64': '92a21aca5713f20faf9a87590cdfbdce2e34112c',
};
const models = {
  cut: ['wonfy/BiRefNet_lite-ONNX-webgpu', 'model', 244836004, 'b69359ea66471e57f59099d2e84146091a0534d0d56aa2e33d6bc1ef5e92ccca'],
  half: ['wonfy/BiRefNet_lite-ONNX-webgpu', 'model_fp16', 123210389, '2290313b335cfdb867eefac47b46aa2b225793fc3deb4da8dbc86e71e9cff2d7'],
  light: ['Ko033/isnet-general-use-onnx', 'model_quantized', 45902969, '5039225b9a4ac3df55f185d24b7a92d640c86cc4747002d7f23351e394de03a6'],
  encoder: ['Xenova/slimsam-77-uniform', 'vision_encoder', 23276014, '9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0'],
  decoder: ['Xenova/slimsam-77-uniform', 'prompt_encoder_mask_decoder', 16557892, 'f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb'],
  hd: ['Xenova/swin2SR-lightweight-x2-64', 'model', 8078888, 'c2abbfe0cc8e685b5e11964970f8ebe3d24072e904fd5545a30ac31ec1e110db'],
};
const dist = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.27.0/dist/';
let runtime;

async function weights(key, progress) {
  const [repo, file, size, hash] = models[key];
  const url = 'https://huggingface.co/' + repo + '/resolve/' + revisions[repo] + '/onnx/' + file + '.onnx';
  let cache, hit;
  try {
    cache = await caches.open('ce-photo-v1');
    hit = await cache.match(url);
  } catch { /* Navigazione privata o spazio esaurito. */ }

  let bytes;
  if (hit) {
    progress('Apro il modello in cache…');
    bytes = new Uint8Array(await hit.arrayBuffer());
  } else {
    progress('Scarico il modello…', 0);
    const response = await fetch(url);
    if (!response.ok) throw new Error('Modello non disponibile');
    const reader = response.body.getReader();
    bytes = new Uint8Array(size);
    let offset = 0, last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes.set(value, offset);
      offset += value.length;
      const percent = Math.floor(offset * 100 / size);
      if (last !== percent) progress('Scarico il modello…', percent);
      last = percent;
    }
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== hash) {
    await cache?.delete(url);
    throw new Error('Modello incompleto o modificato');
  }
  if (cache && !hit) await cache.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

// Il provider può fallire anche al primo run (shader o operatori non supportati).
// Ripeti tutto il lavoro, inclusi i tasselli HD, con una sessione WASM pulita.
export async function infer(key, progress, run) {
  if (!runtime) {
    progress('Preparo il motore IA…');
    runtime = await import(/* webpackIgnore: true */ dist + 'ort.webgpu.min.mjs');
    runtime.env.wasm.numThreads = 1;
    runtime.env.webgpu.powerPreference = 'high-performance';
    runtime.env.wasm.wasmPaths = dist;
  }
  const bytes = await weights(key, progress);
  // Le convoluzioni di BiRefNet superano la memoria WASM: in quel caso
  // separate() usa ISNet. SAM e HD ritentano con gli stessi pesi.
  const gpuOnly = key === 'cut' || key === 'half';
  const attempts = gpuOnly ? [true] : key === 'light' || !navigator.gpu ? [false] : [true, false];
  for (const gpu of attempts) {
    const backend = gpu ? 'WebGPU' : 'WASM';
    progress('Elaborazione con ' + backend + '…');
    let session;
    try {
      session = await runtime.InferenceSession.create(bytes, {
        executionProviders: gpu ? ['webgpu'] : ['wasm'],
      });
      return await run(session, runtime.Tensor, backend);
    } catch (error) {
      if (!gpu || gpuOnly) throw error;
      console.warn('Passo a WASM', error);
    } finally {
      await session?.release();
    }
  }
}

export function pixels(source, width, height, size = width, normalize = true, skipTransparent = false) {
  // I tasselli HD sono già canvas delle dimensioni richieste.
  const reuse = source.width === width && source.height === height;
  const ctx = (reuse ? source : new OffscreenCanvas(width, height)).getContext('2d');
  if (!reuse) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
  }
  const rgba = ctx.getImageData(0, 0, width, height).data;
  if (skipTransparent) {
    let i = 3;
    while (i < rgba.length && !rgba[i]) i += 4;
    if (i >= rgba.length) return null;
  }
  const n = size * size, values = new Float32Array(n * 3);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        const v = rgba[(y * width + x) * 4 + c] / 255;
        values[c * n + y * size + x] = normalize ? (v - mean[c]) / std[c] : v;
      }
    }
  }
  return values;
}
