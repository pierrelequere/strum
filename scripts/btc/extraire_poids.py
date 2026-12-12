"""Lecture d'un checkpoint PyTorch au format « legacy » (avant 1.6) sans PyTorch, avec numpy.
Seuls les tenseurs, leurs stockages et les dictionnaires sont acceptés : toute autre classe est refusée."""
import pickle, struct, collections, numpy as np, sys

DT = {'FloatStorage': np.float32, 'DoubleStorage': np.float64, 'LongStorage': np.int64, 'IntStorage': np.int32, 'HalfStorage': np.float16, 'ByteStorage': np.uint8}


class Storage:
    def __init__(self, kind, key, numel):
        self.kind, self.key, self.numel = kind, key, numel
        self.data = None


def rebuild_tensor(storage, offset, size, stride, *rest):
    return ('tensor', storage, offset, tuple(size), tuple(stride))


class U(pickle.Unpickler):
    def __init__(self, f, storages):
        super().__init__(f, encoding='latin1')
        self.storages = storages

    def find_class(self, mod, name):
        if mod == 'torch._utils' and name in ('_rebuild_tensor_v2', '_rebuild_tensor'):
            return rebuild_tensor
        if mod == 'collections' and name == 'OrderedDict':
            return collections.OrderedDict
        if mod == 'torch' and name in DT:
            return name
        # nombres numpy (moyenne et écart-type de normalisation) : reconstruits à la main
        if mod in ('numpy.core.multiarray', 'numpy._core.multiarray') and name == 'scalar':
            return lambda dtype, data=b'': np.frombuffer(data, dtype=dtype)[0]
        if mod == 'numpy' and name == 'dtype':
            return np.dtype
        if mod == '_codecs' and name == 'encode':  # octets écrits en texte (protocole 2)
            return lambda text, enc='latin1': str(text).encode(enc)
        raise pickle.UnpicklingError(f'classe refusée : {mod}.{name}')

    def persistent_load(self, pid):
        _, kind, key, loc, numel, view = pid
        if kind not in DT:
            raise pickle.UnpicklingError(f'stockage refusé : {kind}')
        if key not in self.storages:
            self.storages[key] = Storage(kind, key, numel)
        return self.storages[key]


def load(path):
    f = open(path, 'rb')
    for _ in range(3):  # numéro magique, version, infos système
        pickle.Unpickler(f).load() if False else _safe_small(f)
    storages = {}
    obj = U(f, storages).load()
    keys = _safe_small(f)
    for k in keys:
        st = storages[k]
        n = struct.unpack('<q', f.read(8))[0]
        dt = DT[st.kind]
        st.data = np.frombuffer(f.read(n * np.dtype(dt).itemsize), dtype=dt)

    def materialize(x):
        if isinstance(x, tuple) and x and x[0] == 'tensor':
            _, st, off, size, stride = x
            if not size:
                return st.data[off].copy()
            return np.lib.stride_tricks.as_strided(st.data[off:], shape=size, strides=[s * st.data.itemsize for s in stride]).copy()
        if isinstance(x, dict):
            return {k: materialize(v) for k, v in x.items()}
        return x
    return materialize(obj)


class _Plain(pickle.Unpickler):
    def find_class(self, mod, name):
        raise pickle.UnpicklingError(f'classe refusée : {mod}.{name}')


def _safe_small(f):
    return _Plain(f, encoding='latin1').load()


if __name__ == '__main__':
    ck = load(sys.argv[1])
    print(list(ck.keys()))
    for k, v in list(ck['model'].items())[:30]:
        print(k, getattr(v, 'shape', v))
    print('... total', len(ck['model']))
    print('mean', np.shape(ck['mean']), 'std', np.shape(ck['std']))
    if len(sys.argv) > 2:
        np.savez(sys.argv[2], mean=np.asarray(ck['mean'], np.float32), std=np.asarray(ck['std'], np.float32), **{k: v.astype(np.float32) for k, v in ck['model'].items()})
        print('écrit', sys.argv[2])
