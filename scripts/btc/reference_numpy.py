"""Inférence BTC (Park et al., ISMIR 2019) en numpy, à partir des poids extraits, pour vérification."""
import numpy as np, librosa, math, sys, json

W = dict(np.load('/home/claude/btc/work/btc_large.npz'))
MEAN, STD = float(W.pop('mean')), float(W.pop('std'))
T, H, NH = 108, 128, 4
ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
QUAL = ['min', 'maj', 'dim', 'aug', 'min6', 'maj6', 'min7', 'minmaj7', 'maj7', '7', 'dim7', 'hdim7', 'sus2', 'sus4']


def label(i):
    if i == 169: return 'N'
    if i == 168: return 'X'
    return ROOTS[i // 14] + ':' + QUAL[i % 14]


def timing(length, ch):
    nts = ch // 2
    inc = math.log(1e4) / (nts - 1)
    inv = np.exp(np.arange(nts) * -inc)
    st = np.arange(length)[:, None] * inv[None, :]
    return np.concatenate([np.sin(st), np.cos(st)], 1).astype(np.float32)


def ln(x, g, b):
    m = x.mean(-1, keepdims=True)
    s = x.std(-1, ddof=1, keepdims=True)
    return g * (x - m) / (s + 1e-6) + b


def conv(x, w, b):  # x [T, Cin], w [Cout, Cin, 3], pad 1/1
    xp = np.pad(x, ((1, 1), (0, 0)))
    return xp[:-2] @ w[:, :, 0].T + xp[1:-1] @ w[:, :, 1].T + xp[2:] @ w[:, :, 2].T + b


def mha(x, p, mask):
    q = x @ W[p + 'query_linear.weight'].T
    k = x @ W[p + 'key_linear.weight'].T
    v = x @ W[p + 'value_linear.weight'].T
    d = H // NH
    out = np.zeros_like(q)
    for h in range(NH):
        sl = slice(h * d, (h + 1) * d)
        lg = (q[:, sl] * d ** -0.5) @ k[:, sl].T + mask
        lg = lg - lg.max(-1, keepdims=True)
        e = np.exp(lg)
        out[:, sl] = (e / e.sum(-1, keepdims=True)) @ v[:, sl]
    return out @ W[p + 'output_linear.weight'].T


def block(x, p, mask):
    y = mha(ln(x, W[p + 'layer_norm_mha.gamma'], W[p + 'layer_norm_mha.beta']), p + 'multi_head_attention.', mask)
    x = x + y
    n = ln(x, W[p + 'layer_norm_ffn.gamma'], W[p + 'layer_norm_ffn.beta'])
    c = p + 'positionwise_convolution.layers.'
    h = np.maximum(0, conv(n, W[c + '0.conv.weight'], W[c + '0.conv.bias']))
    h = np.maximum(0, conv(h, W[c + '1.conv.weight'], W[c + '1.conv.bias']))
    return x + h


FWD = np.triu(np.full((T, T), -np.inf), 1)
BWD = FWD.T.copy()
SIG = timing(T, H)


def forward(feat):  # feat [T, 144] normalisé
    x = feat @ W['self_attn_layers.embedding_proj.weight'].T + SIG
    for l in range(8):
        p = f'self_attn_layers.self_attn_layers.{l}.'
        a = block(x, p + 'attn_block.', FWD)
        b = block(x, p + 'backward_attn_block.', BWD)
        x = np.concatenate([a, b], 1) @ W[p + 'linear.weight'].T + W[p + 'linear.bias']
    x = ln(x, W['self_attn_layers.layer_norm.gamma'], W['self_attn_layers.layer_norm.beta'])
    return x @ W['output_layer.output_projection.weight'].T + W['output_layer.output_projection.bias']


def features(y, sr=22050):
    out = []
    n = int(sr * 10)
    for s in range(0, len(y), n):
        out.append(librosa.cqt(y[s:s + n], sr=sr, n_bins=144, bins_per_octave=24, hop_length=2048))
    return np.log(np.abs(np.concatenate(out, 1)) + 1e-6).T.astype(np.float32)


def recognize(y, sr=22050):
    f = (features(y, sr) - MEAN) / STD
    pad = T - f.shape[0] % T
    f = np.pad(f, ((0, pad), (0, 0)))
    pred = np.concatenate([forward(f[i:i + T]).argmax(-1) for i in range(0, f.shape[0], T)])[: f.shape[0] - pad]
    unit = 10 / T
    ev = []
    for i, c in enumerate(pred):
        if not ev or ev[-1][1] != c: ev.append((i * unit, int(c)))
    return [(t, label(c)) for t, c in ev]


if __name__ == '__main__':
    import os
    print([k for k in W if 'output' in k and 'layer' in k][:4])
