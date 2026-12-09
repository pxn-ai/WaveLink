// WaveLink native radio engine: the ANTSDR's sample streams in C++, for the TD-CDMA game latency.
//
// The GNU Radio flowgraph still encodes and decodes; its two radio blocks are replaced by stand-ins
// (wavelink/native_io.py) that hand their samples to this engine through a C ABI (ctypes):
//
//   flowgraph TX output --wl_tx_write--> bulk ring --+
//                                                    +--> TX thread: one device buffer at a time --> libiio push
//   late bursts (a car update built at the last      |    (sum of the bulk samples and the late bursts that fall
//   moment, already filtered) --wl_tx_late---------->+     into it), real-time priority where the OS allows it
//
//   libiio refill --> RX thread --> RX ring (~1 s) --wl_rx_read--> flowgraph RX input
//
// Why: with GNU Radio's Pluto blocks a burst waits behind libiio's 4 kernel buffers + 1 of the transmit buffer
// size (65536 samples: ~82 ms at 4 MS/s), because the flowgraph's Python blocks can stall for tens of ms and the
// queue must cover that.  Here the device queue can be small (a few ms), because the thread that feeds it never
// waits for Python: when the flowgraph is late the engine sends zeros in its place and keeps every sample on its
// own index (the TX -> RX timing stays put), and the bursts that matter most skip the flowgraph altogether.
// The receive side never blocks on Python either: a slow flowgraph lags in the RX ring instead of losing
// buffers on the device (RX overflows); if it ever falls a whole ring behind, it gets zeros in place of the
// lost samples, so its sample count (the TD-CDMA timing) stays right.
//
// The flowgraph may run up to `bulk target` samples ahead of the device.  The engine watches how much of
// that lead the flowgraph's stalls eat (its Python blocks wait for the GIL) and keeps the target at the most
// eaten in the last 10 s plus 10 ms spare: up at once, down 2 ms a second; a burst lost anyway (the
// flowgraph fell further behind) adds 10 ms.  Between the configured floor and 120 ms.  Timing slips (the DAC running dry, the ADC losing samples: the device's status
// register, or the fake air's counters) are counted: the TD-CDMA layer measures its TX -> RX offset again.
//
// Backends: "ip:..." / "usb:..." (libiio 0.x, loaded at run time, with libad9361 for the 'Auto' filter, as
// gr-iio does), and "fakeshm:<path>" (a slot of the fake ANTSDR air, wavelink/fake_antsdr.py, for tests).
// Build: python3 -m wavelink build-native   (c++ -O2 -std=c++17 -shared -fPIC -pthread)

#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <sched.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#ifdef __APPLE__
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <mach/thread_policy.h>
#endif

#define WL_API extern "C" __attribute__((visibility("default")))

namespace {

// Python's time.monotonic_ns(), which the fake air stamps its clock with: on macOS mach_absolute_time()
// (CLOCK_UPTIME_RAW: stops while the Mac sleeps; CLOCK_MONOTONIC there doesn't, and differs by every sleep
// since boot), on Linux CLOCK_MONOTONIC
int64_t mono_ns() {
#ifdef __APPLE__
    return int64_t(clock_gettime_nsec_np(CLOCK_UPTIME_RAW));
#else
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return int64_t(ts.tv_sec) * 1000000000LL + ts.tv_nsec;
#endif
}

void sleep_s(double s) {
    if (s <= 0) return;
    std::this_thread::sleep_for(std::chrono::duration<double>(s));
}

// ------------------------------------------------------------------ libiio 0.x (dlopen: no headers needed)
struct iio_context;
struct iio_device;
struct iio_channel;
struct iio_buffer;

struct Iio {
    void* lib = nullptr;
    void* ad = nullptr;
    iio_context* (*create_context_from_uri)(const char*) = nullptr;
    void (*context_destroy)(iio_context*) = nullptr;
    int (*context_set_timeout)(iio_context*, unsigned int) = nullptr;
    iio_device* (*context_find_device)(const iio_context*, const char*) = nullptr;
    iio_channel* (*device_find_channel)(const iio_device*, const char*, bool) = nullptr;
    void (*channel_enable)(iio_channel*) = nullptr;
    int (*channel_attr_write_longlong)(const iio_channel*, const char*, long long) = nullptr;
    int (*channel_attr_write_bool)(const iio_channel*, const char*, bool) = nullptr;
    ssize_t (*channel_attr_write)(const iio_channel*, const char*, const char*) = nullptr;
    ssize_t (*channel_attr_read)(const iio_channel*, const char*, char*, size_t) = nullptr;
    int (*device_set_kernel_buffers_count)(const iio_device*, unsigned int) = nullptr;
    iio_buffer* (*device_create_buffer)(const iio_device*, size_t, bool) = nullptr;
    void (*buffer_destroy)(iio_buffer*) = nullptr;
    ssize_t (*buffer_push)(iio_buffer*) = nullptr;
    ssize_t (*buffer_refill)(iio_buffer*) = nullptr;
    void* (*buffer_start)(const iio_buffer*) = nullptr;
    void* (*buffer_end)(const iio_buffer*) = nullptr;
    ptrdiff_t (*buffer_step)(const iio_buffer*) = nullptr;
    void* (*buffer_first)(const iio_buffer*, const iio_channel*) = nullptr;
    void (*strerror)(int, char*, size_t) = nullptr;
    int (*reg_read)(iio_device*, uint32_t, uint32_t*) = nullptr;
    int (*reg_write)(iio_device*, uint32_t, uint32_t) = nullptr;
    int (*set_bb_rate)(iio_device*, unsigned long) = nullptr;     // libad9361
};

template <typename F>
bool sym(void* lib, const char* name, F& out) {
    out = reinterpret_cast<F>(dlsym(lib, name));
    return out != nullptr;
}

std::string load_iio(Iio& io, const char* libiio, const char* libad) {
    io.lib = dlopen(libiio, RTLD_NOW | RTLD_GLOBAL);
    if (!io.lib) return std::string("cannot load libiio (") + libiio + "): " + dlerror();
    bool ok = sym(io.lib, "iio_create_context_from_uri", io.create_context_from_uri) &&
              sym(io.lib, "iio_context_destroy", io.context_destroy) &&
              sym(io.lib, "iio_context_set_timeout", io.context_set_timeout) &&
              sym(io.lib, "iio_context_find_device", io.context_find_device) &&
              sym(io.lib, "iio_device_find_channel", io.device_find_channel) &&
              sym(io.lib, "iio_channel_enable", io.channel_enable) &&
              sym(io.lib, "iio_channel_attr_write_longlong", io.channel_attr_write_longlong) &&
              sym(io.lib, "iio_channel_attr_write_bool", io.channel_attr_write_bool) &&
              sym(io.lib, "iio_channel_attr_write", io.channel_attr_write) &&
              sym(io.lib, "iio_channel_attr_read", io.channel_attr_read) &&
              sym(io.lib, "iio_device_set_kernel_buffers_count", io.device_set_kernel_buffers_count) &&
              sym(io.lib, "iio_device_create_buffer", io.device_create_buffer) &&
              sym(io.lib, "iio_buffer_destroy", io.buffer_destroy) &&
              sym(io.lib, "iio_buffer_push", io.buffer_push) &&
              sym(io.lib, "iio_buffer_refill", io.buffer_refill) &&
              sym(io.lib, "iio_buffer_start", io.buffer_start) &&
              sym(io.lib, "iio_buffer_end", io.buffer_end) &&
              sym(io.lib, "iio_buffer_step", io.buffer_step) &&
              sym(io.lib, "iio_buffer_first", io.buffer_first) &&
              sym(io.lib, "iio_strerror", io.strerror);
    if (!ok) return "libiio has no libiio 0.x API (the engine needs libiio 0.x, as gr-iio)";
    sym(io.lib, "iio_device_reg_read", io.reg_read);
    sym(io.lib, "iio_device_reg_write", io.reg_write);
    if (libad && *libad) {
        io.ad = dlopen(libad, RTLD_NOW | RTLD_GLOBAL);
        if (io.ad) sym(io.ad, "ad9361_set_bb_rate", io.set_bb_rate);
    }
    return "";
}

// ------------------------------------------------------------------ fake air slot (wavelink/fake_antsdr.py)
enum {
    H_MAGIC, H_VER, H_RING, H_TXW, H_TXR, H_RXW, H_RXR, H_GEN, H_ACK, H_BEAT, H_AIRBEAT, H_TXATT,
    H_RXGAIN, H_FREQ, H_RATE, H_TXB, H_RXB, H_RXON, H_UNDER, H_UNDER_S, H_OVER, H_OVER_S, H_PID,
    H_AIRCLK, H_CLIP_TX, H_AIRWALL, H_SPEED, H_BLOCK, H_UNPLUG
};
const int SHM_HDR = 64;

inline int64_t ld(int64_t* p) { return __atomic_load_n(p, __ATOMIC_ACQUIRE); }
inline void st(int64_t* p, int64_t v) { __atomic_store_n(p, v, __ATOMIC_RELEASE); }

// rings of R complex samples (interleaved float I/Q), indexed by absolute sample number: block copies
inline void ring_get(const float* ring, int64_t R, int64_t idx, int64_t n, float* dst) {
    if (n <= 0) return;
    int64_t i = idx % R, k = std::min<int64_t>(n, R - i);
    std::memcpy(dst, ring + 2 * i, size_t(k) * 8);
    if (k < n) std::memcpy(dst + 2 * k, ring, size_t(n - k) * 8);
}
inline void ring_put(float* ring, int64_t R, int64_t idx, int64_t n, const float* src) {
    if (n <= 0) return;
    int64_t i = idx % R, k = std::min<int64_t>(n, R - i);
    std::memcpy(ring + 2 * i, src, size_t(k) * 8);
    if (k < n) std::memcpy(ring, src + 2 * k, size_t(n - k) * 8);
}

void name_thread(const char* name) {
#ifdef __APPLE__
    pthread_setname_np(name);
#else
    pthread_setname_np(pthread_self(), name);
#endif
}

// ------------------------------------------------------------------ the engine
enum Stat {
    S_TX_BUFFERS, S_RX_BUFFERS, S_TX_GAP_SAMPLES, S_TX_GAPS, S_BULK_DROPPED, S_LATE_QUEUED, S_LATE_MISSED,
    S_LATE_MIXED, S_RX_OVERFLOWS, S_RX_LOST_SAMPLES, S_TX_ERRORS, S_RX_ERRORS, S_TX_CLIPPED, S_RT_TX, S_RT_RX,
    S_TX_PUSH_MAX_US, S_RX_REFILL_MAX_US, S_BULK_LOST, S_TX_UNDERRUNS, S_RX_DEV_OVERFLOWS, S_BULK_TARGET,
    S_TX_PLAYED, S_REG_OK, S_LOCK_WAIT_MAX_US, S_TX_QUEUE_MIN, S_TX_GAP_MAX_US, S_N
};

struct Late {
    int64_t at;
    std::vector<float> iq;                     // interleaved I/Q
};

struct Engine {
    // configuration
    std::string uri;
    double fs = 4e6;
    int txN = 8192, rxN = 8192, kTx = 2, kRx = 4, prio = 0;
    std::atomic<int64_t> bulk_target{0};       // samples the flowgraph may run ahead (see the top)
    int64_t bulk_floor = 0, bulk_max = 0;
    std::atomic<int64_t> last_loss_ns{0};
    int64_t used_max[10] = {0};                // most of the lead the flowgraph's stalls ate, per second
    int64_t used_sec = 0;
    std::atomic<int64_t> first_write_ns{0};    // the flowgraph's first samples (its start-up doesn't count)
    bool shm = false;
    std::string err;
    // libiio
    Iio io;
    iio_context* ctx = nullptr;                // settings and the TX stream
    iio_context* ctx_rx = nullptr;             // the RX stream: its own connection, as gr-iio's Source has
    iio_device *phy = nullptr, *txd = nullptr, *rxd = nullptr;
    iio_device* rxd_cfg = nullptr;             // the RX core on the settings connection (decimation)
    iio_channel *ti = nullptr, *tq = nullptr, *ri = nullptr, *rq = nullptr;
    iio_buffer *txb = nullptr, *rxb = nullptr;
    // fake air slot
    int64_t* hdr = nullptr;
    float* shm_tx = nullptr;
    float* shm_rx = nullptr;
    int64_t shm_ring = 0;
    size_t shm_size = 0;
    void* shm_base = nullptr;
    // bulk TX ring (samples from the flowgraph, each on its absolute index)
    std::vector<float> bulk;
    int64_t BR = 0;
    std::atomic<int64_t> bulk_w{0};            // next index the flowgraph writes
    std::atomic<int64_t> fill_end{0};          // samples before this are (being) assembled into device buffers
    std::mutex bulk_mu;
    std::condition_variable bulk_cv;
    // late bursts
    std::mutex late_mu;
    std::vector<Late> late;
    // RX ring
    std::vector<float> rxr;
    int64_t RR = 0;
    std::atomic<int64_t> rx_w{0};
    int64_t rx_r = 0;
    int64_t rx_zero = 0;                       // zeros the reader gets in place of samples lost (ring overflow)
    // the DAC's play position (libiio: estimated from the pushes; fake air: its read index)
    std::atomic<int64_t> pushed{0};
    std::atomic<int64_t> last_push_ns{0};
    std::mutex rx_mu;
    std::condition_variable rx_cv;
    // threads
    std::thread txt, rxt;
    std::atomic<bool> run{false};
    std::atomic<int64_t> stats[S_N];

    Engine() {
        for (auto& s : stats) s.store(0);
    }
};

void set_err(Engine* e, const std::string& m) {
    e->err = m;
}

std::string iio_err(Engine* e, int code) {
    char buf[256] = {0};
    if (e->io.strerror) e->io.strerror(code < 0 ? -code : code, buf, sizeof buf);
    return buf;
}

bool rt_thread(int prio, double period_s) {
    (void)period_s;
    if (prio <= 0) return false;
#ifdef __APPLE__
    // Mach time-constraint policy (what audio threads use): this thread needs ~1/4 of every period
    mach_timebase_info_data_t tb;
    mach_timebase_info(&tb);
    double ns2abs = double(tb.denom) / double(tb.numer);
    thread_time_constraint_policy_data_t pol;
    pol.period = uint32_t(period_s * 1e9 * ns2abs);
    pol.computation = uint32_t(period_s * 0.25e9 * ns2abs);
    pol.constraint = uint32_t(period_s * 0.9e9 * ns2abs);
    pol.preemptible = 1;
    return thread_policy_set(mach_thread_self(), THREAD_TIME_CONSTRAINT_POLICY, (thread_policy_t)&pol,
                             THREAD_TIME_CONSTRAINT_POLICY_COUNT) == KERN_SUCCESS;
#else
    struct sched_param sp;
    sp.sched_priority = prio;
    return pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp) == 0;
#endif
}

// ---- device buffers ----------------------------------------------------------------------------
// TX: assemble [S, S+N) from the bulk ring and the late bursts, interleaved float I/Q in `out`
void assemble(Engine* e, int64_t S, int N, float* out) {
    int64_t w = e->bulk_w.load(std::memory_order_acquire);
    int64_t lo = std::max<int64_t>(S, w - e->BR + e->txN);   // (older than the ring holds: gone)
    int64_t hi = std::min<int64_t>(S + N, w);
    if (lo > S) std::memset(out, 0, size_t(2 * (std::min<int64_t>(lo, S + N) - S)) * sizeof(float));
    if (hi > lo) ring_get(e->bulk.data(), e->BR, lo, hi - lo, out + 2 * (lo - S));
    if (hi < S + N) {
        int64_t from = std::max<int64_t>(hi, S);
        std::memset(out + 2 * (from - S), 0, size_t(2 * (S + N - from)) * sizeof(float));
        if (S + N - from > 0) {
            e->stats[S_TX_GAP_SAMPLES] += S + N - from;
            e->stats[S_TX_GAPS] += 1;
        }
    }
    // late bursts: fill_end moves under the same lock as wl_tx_late checks it
    int64_t tl = mono_ns();
    std::lock_guard<std::mutex> g(e->late_mu);
    int64_t wait_us = (mono_ns() - tl) / 1000;
    if (wait_us > e->stats[S_LOCK_WAIT_MAX_US]) e->stats[S_LOCK_WAIT_MAX_US] = wait_us;
    e->fill_end.store(S + N, std::memory_order_release);
    std::vector<Late> keep;
    for (auto& b : e->late) {
        int64_t n = int64_t(b.iq.size() / 2);
        int64_t a = std::max(b.at, S), z = std::min(b.at + n, S + N);
        for (int64_t i = a; i < z; ++i) {
            out[2 * (i - S)] += b.iq[2 * (i - b.at)];
            out[2 * (i - S) + 1] += b.iq[2 * (i - b.at) + 1];
        }
        if (b.at >= S && b.at < S + N) e->stats[S_LATE_MIXED] += 1;
        if (b.at + n > S + N) keep.push_back(std::move(b));
    }
    e->late.swap(keep);
}

// The DMA status register (ADI AXI cores, through libiio's debug register access, as gr-iio checks it):
// TX core bit 0 = the DAC ran dry (underflow), RX core bit 2 = the ADC overflowed.  Write 1 to clear.
// Returns 1 if the bit was set (and clears it), 0 if not, -1 if the register can't be read.
int status_bit(Engine* e, iio_device* d, uint32_t bit) {
    if (!e->io.reg_read || !e->io.reg_write || !d) return -1;
    uint32_t v = 0;
    if (e->io.reg_read(d, 0x80000088, &v) < 0) return -1;
    if (!(v & bit)) return 0;
    e->io.reg_write(d, 0x80000088, v);
    return 1;
}

// Follows the flowgraph's lag (see the top).  slack: how far ahead of the buffer just assembled the
// flowgraph's samples reached (negative: it was behind).
void bulk_follow(Engine* e, int64_t now, int64_t slack, int64_t& last) {
    int64_t f = e->first_write_ns.load();
    if (!f || now - f < 2000000000LL) return;
    int64_t target = e->bulk_target.load();
    int64_t used = target + e->txN - slack;    // (the writer keeps target + one buffer when it can)
    int64_t sec = now / 1000000000LL;
    if (sec != e->used_sec) {
        for (int64_t k = e->used_sec + 1; k <= sec && k <= e->used_sec + 10; ++k) e->used_max[k % 10] = 0;
        e->used_sec = sec;
    }
    int64_t& m = e->used_max[sec % 10];
    if (used > m) m = used;
    int64_t worst = 0;
    for (int64_t v : e->used_max) worst = std::max(worst, v);
    int64_t want = std::min(e->bulk_max, std::max(e->bulk_floor, worst + int64_t(0.01 * e->fs)));
    if (want > target) {
        e->bulk_target.store(want);
    } else if (now - last >= 100000000) {      // down 2 ms a second, in steps
        double dt = std::min(1.0, (now - last) * 1e-9);
        last = now;
        if (now - e->last_loss_ns.load() > 5000000000LL && target > want)
            e->bulk_target.store(std::max(want, target - int64_t(0.002 * dt * e->fs)));
        return;
    }
    if (now - last >= 100000000) last = now;
}

void tx_loop(Engine* e) {
    name_thread("wavelink-tx");
    e->stats[S_RT_TX] = rt_thread(e->prio, e->txN / e->fs) ? 1 : 0;
    const int N = e->txN;
    std::vector<float> tmp(2 * N);
    int64_t S = 0;
    int64_t last_beat = 0, last_decay = mono_ns(), last_reg = 0;
    int64_t t_start = 0;                       // (libiio) when the DAC started, for the underrun estimate
    int64_t last_write = 0;                    // (fake air) when the last buffer went into its ring
    int reg_ok = -1;                           // (libiio) the status register can be read: 1, can't: 0
    while (e->run.load()) {
        assemble(e, S, N, tmp.data());
        bulk_follow(e, mono_ns(), e->bulk_w.load() - (S + N), last_decay);
        int clipped = 0;
        if (e->shm) {
            int64_t* h = e->hdr;
            // a DMA keeps k_tx - 1 buffers queued while it plays one; the fake air takes whole blocks
            // (16384 samples) at once, so it needs that much more for the same margin
            int64_t blk = ld(&h[H_BLOCK]);
            int64_t limit = int64_t(e->kTx - 1) * N + std::max<int64_t>(0, blk - N);
            while (e->run.load()) {            // the DAC plays the queue at the sample rate
                int64_t queued = ld(&h[H_TXW]) - ld(&h[H_TXR]);
                // the air is a process too: when it runs late it plays the blocks it owes back to back,
                // faster than any DAC.  A DAC would have played them by now, so they are queued as if it had
                // (no samples go out earlier: the air still plays them in order, on its own clock)
                double sp = ld(&h[H_SPEED]) * 1e-6;
                double owed = (mono_ns() - ld(&h[H_AIRWALL])) * 1e-9 * e->fs * (sp > 0 ? sp : 1.0) - blk;
                int64_t lag = std::min<int64_t>(int64_t(0.25 * e->fs), std::max<int64_t>(0, int64_t(owed)));
                if (queued <= limit + lag) break;
                // (at most 0.5 ms: an air that ran late takes its blocks back to back to catch up, faster
                // than any DAC, and the queue must be topped up between them)
                sleep_s(std::min(0.0005, std::max(0.0002, double(queued - limit) / e->fs)));
            }
            int64_t w = ld(&h[H_TXW]);
            {
                int64_t q = w - ld(&h[H_TXR]);
                if (e->stats[S_TX_BUFFERS] > 100 && (e->stats[S_TX_QUEUE_MIN] == 0 || q < e->stats[S_TX_QUEUE_MIN]))
                    e->stats[S_TX_QUEUE_MIN] = std::max<int64_t>(1, q);
                int64_t tn = mono_ns();
                if (last_write && e->stats[S_TX_BUFFERS] > 100) {
                    int64_t gap = (tn - last_write) / 1000;
                    if (gap > e->stats[S_TX_GAP_MAX_US]) e->stats[S_TX_GAP_MAX_US] = gap;
                }
                last_write = tn;
            }
            for (int i = 0; i < 2 * N; ++i) {      // fc32 -> the DAC: full scale 1.0
                float v = tmp[i];
                if (v > 1.f || v < -1.f) {
                    clipped = 1;
                    tmp[i] = v > 1.f ? 1.f : -1.f;
                }
            }
            ring_put(e->shm_tx, e->shm_ring, w, N, tmp.data());
            st(&h[H_TXW], w + N);
            if (clipped) st(&h[H_CLIP_TX], ld(&h[H_CLIP_TX]) + 1);
            int64_t now = mono_ns();
            if (now - last_beat > 50000000) {
                st(&h[H_BEAT], now);
                last_beat = now;
            }
            e->stats[S_TX_UNDERRUNS] = ld(&h[H_UNDER]);
            e->stats[S_RX_DEV_OVERFLOWS] = ld(&h[H_OVER]);
            e->stats[S_TX_PLAYED] = ld(&h[H_TXR]);
            e->pushed.store(w + N);
            e->last_push_ns.store(now);
        } else {
            // fc32 -> int16 as gr-iio does (x 32768, saturating)
            char* p_i = static_cast<char*>(e->io.buffer_first(e->txb, e->ti));
            char* p_q = static_cast<char*>(e->io.buffer_first(e->txb, e->tq));
            ptrdiff_t step = e->io.buffer_step(e->txb);
            for (int i = 0; i < N; ++i) {
                float re = tmp[2 * i] * 32768.f, im = tmp[2 * i + 1] * 32768.f;
                if (re > 32767.f || re < -32768.f || im > 32767.f || im < -32768.f) {
                    clipped = 1;
                    re = std::fmax(-32768.f, std::fmin(32767.f, re));
                    im = std::fmax(-32768.f, std::fmin(32767.f, im));
                }
                *reinterpret_cast<int16_t*>(p_i + i * step) = int16_t(std::lrint(re));
                *reinterpret_cast<int16_t*>(p_q + i * step) = int16_t(std::lrint(im));
            }
            int64_t t0 = mono_ns();
            int64_t P = e->pushed.load();
            if (reg_ok != 1 && t_start) {          // (no status register: the DAC ran dry if it has played
                double played = (t0 - t_start) * 1e-9 * e->fs;    // more than we gave it)
                if (played > double(P) + 0.5 * N) {
                    e->stats[S_TX_UNDERRUNS] += 1;
                    t_start = t0 - int64_t(double(P) / e->fs * 1e9);
                }
            }
            ssize_t r = e->io.buffer_push(e->txb);   // waits for a free kernel buffer: the DAC's pace
            int64_t t1 = mono_ns();
            int64_t us = (t1 - t0) / 1000;
            if (us > e->stats[S_TX_PUSH_MAX_US]) e->stats[S_TX_PUSH_MAX_US] = us;
            if (r >= 0) {
                if (!t_start) t_start = t0;          // (the first buffer starts the DAC)
                e->pushed.store(P + N);
                e->last_push_ns.store(t1);
                // the estimate follows the DAC's clock: it has played at least all but the queue
                double lo = double(P + N - int64_t(e->kTx + 1) * N);
                if ((t1 - t_start) * 1e-9 * e->fs < lo) t_start = t1 - int64_t(lo / e->fs * 1e9);
                if (t1 - last_reg > 100000000) {     // the status register, 10 times a second
                    last_reg = t1;
                    int b = status_bit(e, e->txd, 1);
                    if (reg_ok == -1) {
                        reg_ok = b >= 0 ? 1 : 0;     // (the first read only clears an old flag)
                        e->stats[S_REG_OK] = reg_ok;
                    } else if (b == 1) {
                        e->stats[S_TX_UNDERRUNS] += 1;
                    }
                }
            }
            if (r < 0) {
                e->stats[S_TX_ERRORS] += 1;
                if (e->stats[S_TX_ERRORS] > 20) {
                    set_err(e, "TX push failed: " + iio_err(e, int(r)));
                    e->run.store(false);
                    break;
                }
                sleep_s(0.01);
            }
        }
        if (clipped) e->stats[S_TX_CLIPPED] += 1;
        e->stats[S_TX_BUFFERS] += 1;
        S += N;
        e->stats[S_BULK_TARGET] = e->bulk_target.load();
        {
            std::lock_guard<std::mutex> g(e->bulk_mu);
        }
        e->bulk_cv.notify_all();
    }
}

void rx_loop(Engine* e) {
    name_thread("wavelink-rx");
    e->stats[S_RT_RX] = rt_thread(e->prio, e->rxN / e->fs) ? 1 : 0;
    const int N = e->rxN;
    std::vector<float> tmp(2 * N);
    int64_t last_beat = 0, last_reg = 0;
    int reg_ok = -1;
    while (e->run.load()) {
        if (e->shm) {
            int64_t* h = e->hdr;
            int64_t avail;
            while (e->run.load()) {            // the ADC fills buffers at the sample rate
                avail = ld(&h[H_RXW]) - ld(&h[H_RXR]);
                if (avail >= N) break;
                sleep_s(std::max(0.0003, double(N - avail) / e->fs));
            }
            if (!e->run.load()) break;
            int64_t r = ld(&h[H_RXR]);
            ring_get(e->shm_rx, e->shm_ring, r, N, tmp.data());
            st(&h[H_RXR], r + N);
            int64_t now = mono_ns();
            if (now - last_beat > 50000000) {
                st(&h[H_BEAT], now);
                last_beat = now;
            }
        } else {
            int64_t t0 = mono_ns();
            ssize_t r = e->io.buffer_refill(e->rxb);
            int64_t us = (mono_ns() - t0) / 1000;
            if (us > e->stats[S_RX_REFILL_MAX_US]) e->stats[S_RX_REFILL_MAX_US] = us;
            if (r < 0) {
                e->stats[S_RX_ERRORS] += 1;
                if (e->stats[S_RX_ERRORS] > 20) {
                    set_err(e, "RX refill failed: " + iio_err(e, int(r)));
                    e->run.store(false);
                    break;
                }
                sleep_s(0.01);
                continue;
            }
            int64_t t1 = mono_ns();
            if (reg_ok != 0 && t1 - last_reg > 100000000) {     // the ADC's overflow flag, 10 times a second
                last_reg = t1;
                int b = status_bit(e, e->rxd, 4);
                if (reg_ok == -1) reg_ok = b >= 0 ? 1 : 0;
                else if (b == 1) e->stats[S_RX_DEV_OVERFLOWS] += 1;
            }
            const char* p_i = static_cast<const char*>(e->io.buffer_first(e->rxb, e->ri));
            const char* p_q = static_cast<const char*>(e->io.buffer_first(e->rxb, e->rq));
            ptrdiff_t step = e->io.buffer_step(e->rxb);
            for (int i = 0; i < N; ++i) {           // int16 -> fc32 as gr-iio does (/ 2048)
                tmp[2 * i] = float(*reinterpret_cast<const int16_t*>(p_i + i * step)) / 2048.f;
                tmp[2 * i + 1] = float(*reinterpret_cast<const int16_t*>(p_q + i * step)) / 2048.f;
            }
        }
        {
            std::lock_guard<std::mutex> g(e->rx_mu);
            int64_t w = e->rx_w.load(std::memory_order_relaxed);
            ring_put(e->rxr.data(), e->RR, w, N, tmp.data());
            e->rx_w.store(w + N, std::memory_order_release);
        }
        e->rx_cv.notify_all();
        e->stats[S_RX_BUFFERS] += 1;
    }
    e->rx_cv.notify_all();
}

// ---- libiio device setup -------------------------------------------------------------------
iio_channel* chan(Engine* e, iio_device* d, const char* name, bool out) {
    return d ? e->io.device_find_channel(d, name, out) : nullptr;
}

int attr_ll(Engine* e, iio_device* d, const char* ch, bool out, const char* attr, long long v) {
    iio_channel* c = chan(e, d, ch, out);
    if (!c) return -ENOENT;
    return e->io.channel_attr_write_longlong(c, attr, v);
}

int attr_s(Engine* e, iio_device* d, const char* ch, bool out, const char* attr, const char* v) {
    iio_channel* c = chan(e, d, ch, out);
    if (!c) return -ENOENT;
    ssize_t r = e->io.channel_attr_write(c, attr, v);
    return r < 0 ? int(r) : 0;
}

// (gr-iio's handle_decimation_interpolation for rates above 520333 S/s: the FPGA's x8 filter off, i.e. the
// streaming device's sampling_frequency at the highest available value)
void no_decimation(Engine* e, iio_device* d, bool out) {
    iio_channel* c = chan(e, d, "voltage0", out);
    if (!c) return;
    char buf[256] = {0};
    if (e->io.channel_attr_read(c, "sampling_frequency_available", buf, sizeof buf) <= 0) return;
    long long best = 0;
    char* p = buf;
    while (*p) {
        char* q;
        long long v = strtoll(p, &q, 10);
        if (q == p) break;
        if (v > best) best = v;
        p = q;
        while (*p == ' ' || *p == '\n') ++p;
    }
    if (best > 0) e->io.channel_attr_write_longlong(c, "sampling_frequency", best);
}

}  // namespace

// =============================================================================== C ABI
WL_API const char* wl_version() {
    return "wavelink-native 2";
}

// Can libiio (0.x) be loaded from this path?  0: yes; -1: no (err says why).  Opens no radio.
WL_API int wl_probe(const char* libiio, char* err, int errlen) {
    Iio io;
    std::string m = load_iio(io, libiio ? libiio : "libiio.so.0", nullptr);
    if (m.empty()) return 0;
    if (err && errlen > 0) snprintf(err, size_t(errlen), "%s", m.c_str());
    return -1;
}

// uri: "ip:192.168.1.10" (libiio) or "fakeshm:/dev/shm/wavelink-air-1"; libiio / libad9361: library paths
// (libiio backend).  tx_n / rx_n: samples per device buffer; k_tx / k_rx: kernel buffers; bulk_target:
// samples the flowgraph may run ahead of the TX thread; prio: real-time priority (0: none).
WL_API void* wl_open(const char* uri, const char* libiio, const char* libad, double fs, int tx_n, int rx_n,
                     int k_tx, int k_rx, long long bulk_target, int prio, char* err, int errlen) {
    Engine* e = new Engine();
    e->uri = uri ? uri : "";
    e->fs = fs;
    e->txN = tx_n;
    e->rxN = rx_n;
    e->kTx = std::max(1, k_tx);
    e->kRx = std::max(1, k_rx);
    e->prio = prio;
    e->bulk_floor = std::max<int64_t>(0, bulk_target);
    e->bulk_max = std::max<int64_t>(e->bulk_floor, int64_t(0.12 * fs));
    e->bulk_target.store(e->bulk_floor);
    e->BR = std::max<int64_t>(e->bulk_max + 8LL * tx_n, 1 << 18);
    e->bulk.assign(size_t(2 * e->BR), 0.f);
    e->RR = std::max<int64_t>(int64_t(fs * 1.0), 1 << 20);      // ~1 s of receive samples
    e->rxr.assign(size_t(2 * e->RR), 0.f);
    std::string m;
    if (e->uri.rfind("fakeshm:", 0) == 0) {
        e->shm = true;
        std::string path = e->uri.substr(8);
        int fd = open(path.c_str(), O_RDWR);
        if (fd < 0) {
            m = "fakeshm: cannot open " + path;
        } else {
            struct stat sb;
            fstat(fd, &sb);
            e->shm_size = size_t(sb.st_size);
            e->shm_base = mmap(nullptr, e->shm_size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
            close(fd);
            if (e->shm_base == MAP_FAILED) {
                e->shm_base = nullptr;
                m = "fakeshm: mmap failed";
            } else {
                e->hdr = static_cast<int64_t*>(e->shm_base);
                e->shm_ring = e->hdr[H_RING];
                e->shm_tx = reinterpret_cast<float*>(static_cast<char*>(e->shm_base) + SHM_HDR * 8);
                e->shm_rx = reinterpret_cast<float*>(static_cast<char*>(e->shm_base) + SHM_HDR * 8 + e->shm_ring * 8);
            }
        }
    } else {
        m = load_iio(e->io, libiio ? libiio : "libiio.so.0", libad);
        if (m.empty()) {
            e->ctx = e->io.create_context_from_uri(e->uri.c_str());
            e->ctx_rx = e->ctx ? e->io.create_context_from_uri(e->uri.c_str()) : nullptr;
            if (!e->ctx || !e->ctx_rx) {
                m = "Unable to create context for " + e->uri;
            } else {
                e->io.context_set_timeout(e->ctx, 5000);
                e->io.context_set_timeout(e->ctx_rx, 5000);
                e->phy = e->io.context_find_device(e->ctx, "ad9361-phy");
                e->txd = e->io.context_find_device(e->ctx, "cf-ad9361-dds-core-lpc");
                e->rxd = e->io.context_find_device(e->ctx_rx, "cf-ad9361-lpc");
                e->rxd_cfg = e->io.context_find_device(e->ctx, "cf-ad9361-lpc");
                if (!e->phy || !e->txd || !e->rxd || !e->rxd_cfg)
                    m = "not an AD9361 radio (ad9361-phy / cf-ad9361-* missing)";
            }
        }
    }
    if (!m.empty()) {
        if (err && errlen > 0) snprintf(err, size_t(errlen), "%s", m.c_str());
        if (e->ctx_rx) e->io.context_destroy(e->ctx_rx);
        if (e->ctx) e->io.context_destroy(e->ctx);
        if (e->shm_base) munmap(e->shm_base, e->shm_size);
        delete e;
        return nullptr;
    }
    return e;
}

// device settings, as gr-iio's Pluto blocks make them: rx_lo, tx_lo (Hz), rate (S/s; svalue "Auto": libad9361's
// filter for it), tx_bw, rx_bw (Hz), rx_gain_mode (svalue), rx_gain (dB), tx_atten (dB), quadrature, rfdc,
// bbdc (0/1).  The fake air keeps the ones it models.  Returns 0 or a negative errno.
WL_API int wl_config(void* h, const char* key, double v, const char* sv) {
    Engine* e = static_cast<Engine*>(h);
    std::string k = key;
    if (e->shm) {
        int64_t* hd = e->hdr;
        if (k == "rx_lo" || k == "tx_lo") st(&hd[H_FREQ], int64_t(v));
        else if (k == "rate") st(&hd[H_RATE], int64_t(v));
        else if (k == "tx_atten") st(&hd[H_TXATT], int64_t(std::lround(v * 1000)));
        else if (k == "rx_gain") st(&hd[H_RXGAIN], int64_t(std::lround(v * 1000)));
        return 0;
    }
    if (k == "rx_lo") return attr_ll(e, e->phy, "altvoltage0", true, "frequency", (long long)v);
    if (k == "tx_lo") return attr_ll(e, e->phy, "altvoltage1", true, "frequency", (long long)v);
    if (k == "rate") {
        no_decimation(e, e->rxd_cfg, false);
        no_decimation(e, e->txd, true);
        if (sv && std::string(sv) == "Auto" && e->io.set_bb_rate) return e->io.set_bb_rate(e->phy, (unsigned long)v);
        int r = attr_ll(e, e->phy, "voltage0", false, "sampling_frequency", (long long)v);
        if (r == 0) r = attr_ll(e, e->phy, "voltage0", true, "sampling_frequency", (long long)v);
        return r;
    }
    if (k == "tx_bw") return attr_ll(e, e->phy, "voltage0", true, "rf_bandwidth", (long long)v);
    if (k == "rx_bw") return attr_ll(e, e->phy, "voltage0", false, "rf_bandwidth", (long long)v);
    if (k == "rx_gain_mode") return attr_s(e, e->phy, "voltage0", false, "gain_control_mode", sv ? sv : "manual");
    if (k == "rx_gain") {                      // (dB as text, as gr-iio writes it; manual gain mode only)
        char buf[64];
        snprintf(buf, sizeof buf, "%.2f", v);
        return attr_s(e, e->phy, "voltage0", false, "hardwaregain", buf);
    }
    if (k == "tx_atten") {
        iio_channel* c = chan(e, e->phy, "voltage0", true);
        if (!c) return -ENOENT;
        char buf[64];
        snprintf(buf, sizeof buf, "%.2f", -v);
        ssize_t r = e->io.channel_attr_write(c, "hardwaregain", buf);
        return r < 0 ? int(r) : 0;
    }
    iio_channel* c = chan(e, e->phy, "voltage0", false);
    if (!c) return -ENOENT;
    if (k == "quadrature") return e->io.channel_attr_write_bool(c, "quadrature_tracking_en", v != 0);
    if (k == "rfdc") return e->io.channel_attr_write_bool(c, "rf_dc_offset_tracking_en", v != 0);
    if (k == "bbdc") return e->io.channel_attr_write_bool(c, "bb_dc_offset_tracking_en", v != 0);
    return -EINVAL;
}

WL_API int wl_start(void* h, char* err, int errlen) {
    Engine* e = static_cast<Engine*>(h);
    if (e->run.load()) return 0;
    std::string m;
    // a fresh stream, as a new libiio buffer is: every count from 0 (the flowgraph's too)
    e->bulk_w.store(0);
    e->fill_end.store(0);
    e->rx_w.store(0);
    e->rx_r = 0;
    e->rx_zero = 0;
    e->pushed.store(0);
    e->last_push_ns.store(0);
    e->bulk_target.store(e->bulk_floor);
    e->first_write_ns.store(0);
    for (auto& v : e->used_max) v = 0;
    {
        std::lock_guard<std::mutex> g(e->late_mu);
        e->late.clear();
    }
    e->err.clear();
    if (e->shm) {
        st(&e->hdr[H_TXB], e->txN);
        // (the fake air keeps 4 of these for us: room for 16 of its blocks of 16384 - an air that ran late
        // delivers the blocks it owes back to back, faster than any ADC; the engine reads them at once anyway)
        st(&e->hdr[H_RXB], std::max<int64_t>(e->rxN, 65536));
        st(&e->hdr[H_RXON], 1);
    } else if (!e->txb || !e->rxb) {
        e->ti = chan(e, e->txd, "voltage0", true);
        e->tq = chan(e, e->txd, "voltage1", true);
        e->ri = chan(e, e->rxd, "voltage0", false);
        e->rq = chan(e, e->rxd, "voltage1", false);
        if (!e->ti || !e->tq || !e->ri || !e->rq) {
            m = "streaming channels missing";
        } else {
            e->io.channel_enable(e->ti);
            e->io.channel_enable(e->tq);
            e->io.channel_enable(e->ri);
            e->io.channel_enable(e->rq);
            e->io.device_set_kernel_buffers_count(e->rxd, unsigned(e->kRx));
            e->io.device_set_kernel_buffers_count(e->txd, unsigned(e->kTx));
            e->rxb = e->io.device_create_buffer(e->rxd, size_t(e->rxN), false);
            e->txb = e->io.device_create_buffer(e->txd, size_t(e->txN), false);
            if (!e->rxb || !e->txb) m = "Unable to create buffers (is another program using the radio?)";
        }
    }
    if (!m.empty()) {
        if (err && errlen > 0) snprintf(err, size_t(errlen), "%s", m.c_str());
        return -1;
    }
    e->run.store(true);
    e->rxt = std::thread(rx_loop, e);
    e->txt = std::thread(tx_loop, e);
    return 0;
}

WL_API void wl_stop(void* h) {
    Engine* e = static_cast<Engine*>(h);
    e->run.store(false);
    e->bulk_cv.notify_all();
    e->rx_cv.notify_all();
    if (e->txt.joinable()) e->txt.join();
    if (e->rxt.joinable()) e->rxt.join();
    // (a stopped stream gives its buffers back, as gr-iio's blocks do: a restart makes fresh ones)
    if (e->txb) e->io.buffer_destroy(e->txb);
    if (e->rxb) e->io.buffer_destroy(e->rxb);
    e->txb = e->rxb = nullptr;
}

WL_API void wl_close(void* h) {
    Engine* e = static_cast<Engine*>(h);
    wl_stop(h);
    if (e->ctx_rx) e->io.context_destroy(e->ctx_rx);
    if (e->ctx) e->io.context_destroy(e->ctx);
    if (e->shm_base) munmap(e->shm_base, e->shm_size);
    delete e;
}

// The flowgraph's transmit samples, in order (interleaved float I/Q): waits (up to timeout_s) until at least
// min(n, min_take) fit within the bulk target ahead of the TX thread, then takes as many as fit.  Returns
// the samples taken (the caller passes the rest again), 0 on timeout, -1 when stopped.  Samples whose time
// has passed (the flowgraph fell behind) are kept off the air, so every other sample stays on its index.
// (min_take: the flowgraph's block is a Python one; each call costs it the GIL, so it comes in chunks.)
WL_API long long wl_tx_write(void* h, const float* iq, long long n, long long min_take, double timeout_s) {
    Engine* e = static_cast<Engine*>(h);
    if (!e->run.load()) return -1;
    int64_t room;
    {
        std::unique_lock<std::mutex> g(e->bulk_mu);
        auto until = std::chrono::steady_clock::now() + std::chrono::duration<double>(timeout_s);
        while (true) {
            if (!e->run.load()) return -1;
            room = e->fill_end.load() + e->bulk_target.load() + e->txN - e->bulk_w.load();
            if (room > 0 && room >= std::min<long long>(n, min_take)) break;
            if (e->bulk_cv.wait_until(g, until) == std::cv_status::timeout) return 0;
        }
    }
    int64_t take = std::min<int64_t>(n, room);
    int64_t w = e->bulk_w.load();
    if (!w && take) e->first_write_ns.store(mono_ns());
    int64_t fe = e->fill_end.load();
    int64_t gone = std::max<int64_t>(0, std::min<int64_t>(w + take, fe) - w);   // (too late for the DAC)
    if (gone) {
        e->stats[S_BULK_DROPPED] += gone;
        bool burst = false;
        for (int64_t i = 0; i < 2 * gone && !burst; ++i) burst = iq[i] != 0.f;
        if (burst) {                               // a burst of the flowgraph's was lost: give it more lead
            e->stats[S_BULK_LOST] += 1;
            e->last_loss_ns.store(mono_ns());
            int64_t t = e->bulk_target.load();
            e->bulk_target.store(std::min<int64_t>(e->bulk_max, t + int64_t(0.01 * e->fs)));
        }
    }
    ring_put(e->bulk.data(), e->BR, w + gone, take - gone, iq + 2 * gone);
    e->bulk_w.store(w + take, std::memory_order_release);
    return take;
}

// A burst (interleaved float I/Q, the flowgraph's TX scaling) to add at absolute TX sample `at`.  1: queued;
// 0: too late (a device buffer covering `at` has been assembled already).
WL_API int wl_tx_late(void* h, long long at, const float* iq, long long n) {
    Engine* e = static_cast<Engine*>(h);
    std::lock_guard<std::mutex> g(e->late_mu);
    if (at < e->fill_end.load()) {
        e->stats[S_LATE_MISSED] += 1;
        return 0;
    }
    Late b;
    b.at = at;
    b.iq.assign(iq, iq + 2 * n);
    e->late.push_back(std::move(b));
    e->stats[S_LATE_QUEUED] += 1;
    return 1;
}

// A burst given as chips (interleaved float I/Q): shaped here as the flowgraph's transmit chain shapes its
// own - each chip times `gain` (the burst's power and the TX scale), zero-stuffed to sps samples a chip and
// convolved with taps (the Interpolating FIR Filter's output, sample for sample) - and queued at transmit
// sample `at` as wl_tx_late does.  1: queued; 0: too late.
WL_API int wl_tx_late_chips(void* h, long long at, const float* chips, long long n, const float* taps, int ntaps,
                            int sps, float gain) {
    Engine* e = static_cast<Engine*>(h);
    if (at < e->fill_end.load()) {             // (cheap check first: no work for a burst already late)
        e->stats[S_LATE_MISSED] += 1;
        return 0;
    }
    int64_t len = n * sps + ntaps - 1;
    Late b;
    b.at = at;
    b.iq.assign(size_t(2 * len), 0.f);
    float* y0 = b.iq.data();
    for (int64_t i = 0; i < n; ++i) {
        float re = chips[2 * i] * gain, im = chips[2 * i + 1] * gain;
        if (re == 0.f && im == 0.f) continue;
        float* y = y0 + 2 * (i * sps);
        for (int t = 0; t < ntaps; ++t) {
            y[2 * t] += taps[t] * re;
            y[2 * t + 1] += taps[t] * im;
        }
    }
    std::lock_guard<std::mutex> g(e->late_mu);
    if (at < e->fill_end.load()) {
        e->stats[S_LATE_MISSED] += 1;
        return 0;
    }
    e->late.push_back(std::move(b));
    e->stats[S_LATE_QUEUED] += 1;
    return 1;
}

// The first TX sample not yet assembled into a device buffer (a late burst must start at or after it).
WL_API long long wl_tx_position(void* h) {
    return static_cast<Engine*>(h)->fill_end.load();
}

// Samples the flowgraph has written so far (its next index).
WL_API long long wl_tx_written(void* h) {
    return static_cast<Engine*>(h)->bulk_w.load();
}

// The sample the DAC plays now (fake air: exactly; libiio: estimated from the last push, which returned as
// a kernel buffer came free: all but k_tx buffers had been played then).
WL_API long long wl_tx_played(void* h) {
    Engine* e = static_cast<Engine*>(h);
    if (e->shm) return ld(&e->hdr[H_TXR]);
    int64_t P = e->pushed.load(), t = e->last_push_ns.load();
    if (!t) return 0;
    int64_t at = P - int64_t(e->kTx) * e->txN + int64_t((mono_ns() - t) * 1e-9 * e->fs);
    return std::max<int64_t>(0, std::min<int64_t>(at, P));
}

// Received samples (interleaved float I/Q): up to max, waiting up to timeout_s until min(max, min_n) are
// there.  *first: the absolute index of the first.  A reader more than the ring (~1 s) behind loses the
// oldest: it gets zeros in their place (rx_lost_samples), so the indices stay right.
WL_API long long wl_rx_read(void* h, float* out, long long max, long long min_n, double timeout_s,
                            long long* first) {
    Engine* e = static_cast<Engine*>(h);
    std::unique_lock<std::mutex> g(e->rx_mu);
    auto until = std::chrono::steady_clock::now() + std::chrono::duration<double>(timeout_s);
    int64_t want = std::max<int64_t>(1, std::min<int64_t>(max, min_n));
    while (e->rx_w.load() - e->rx_r + e->rx_zero < want) {
        if (!e->run.load()) return -1;
        if (e->rx_cv.wait_until(g, until) == std::cv_status::timeout) return 0;
    }
    int64_t w = e->rx_w.load();
    if (w - e->rx_r > e->RR - e->rxN) {
        int64_t nr = w - (e->RR - e->rxN);
        e->stats[S_RX_OVERFLOWS] += 1;
        e->stats[S_RX_LOST_SAMPLES] += nr - e->rx_r;
        e->rx_zero += nr - e->rx_r;
        e->rx_r = nr;
    }
    if (first) *first = e->rx_r - e->rx_zero;
    int64_t z = std::min<int64_t>(max, e->rx_zero);
    if (z) std::memset(out, 0, size_t(2 * z) * sizeof(float));
    e->rx_zero -= z;
    int64_t n = std::min<int64_t>(max - z, w - e->rx_r);
    ring_get(e->rxr.data(), e->RR, e->rx_r, n, out + 2 * z);
    e->rx_r += n;
    return z + n;
}

WL_API long long wl_rx_available(void* h) {
    Engine* e = static_cast<Engine*>(h);
    std::lock_guard<std::mutex> g(e->rx_mu);
    return e->rx_w.load() - e->rx_r + e->rx_zero;
}

// Counters (see Stat), into out[0..n).  Returns how many there are.
WL_API int wl_stats(void* h, long long* out, int n) {
    Engine* e = static_cast<Engine*>(h);
    for (int i = 0; i < n && i < S_N; ++i) out[i] = e->stats[i].load();
    return S_N;
}

WL_API const char* wl_error(void* h) {
    return static_cast<Engine*>(h)->err.c_str();
}

WL_API int wl_running(void* h) {
    return static_cast<Engine*>(h)->run.load() ? 1 : 0;
}
