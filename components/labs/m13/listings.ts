// Kernel source excerpts shown in the Module 13 labs. Copied from the Linux 7.0 headers installed on the
// author's machine (linux-hwe-7.0-headers-7.0.0-43, Ubuntu 24.04); comments shortened and unrelated
// lines removed (marked "…"); comments marked [course note] are ours. Kernel code: not runnable here.

export const SRC_NOTE = 'Kernel source, Linux 7.0 (include/linux/skbuff.h). Not runnable here: it is shown so you can compare it with the lab.';

export const SKB_HELPERS = `/* [course note] on 64-bit kernels tail and end are offsets from head */
#ifdef NET_SKBUFF_DATA_USES_OFFSET
typedef unsigned int sk_buff_data_t;
#else
typedef unsigned char *sk_buff_data_t;
#endif

static inline unsigned int skb_headroom(const struct sk_buff *skb)
{
	return skb->data - skb->head;
}

static inline int skb_tailroom(const struct sk_buff *skb)
{
	return skb_is_nonlinear(skb) ? 0 : skb->end - skb->tail;
}

/* [course note] its kernel-doc says: "This is only allowed for an empty buffer." */
static inline void skb_reserve(struct sk_buff *skb, int len)
{
	skb->data += len;
	skb->tail += len;
}

static inline void *__skb_put(struct sk_buff *skb, unsigned int len)
{
	void *tmp = skb_tail_pointer(skb);
	SKB_LINEAR_ASSERT(skb);
	skb->tail += len;
	skb->len  += len;
	return tmp;
}

static inline void *__skb_push(struct sk_buff *skb, unsigned int len)
{
	DEBUG_NET_WARN_ON_ONCE(len > INT_MAX);

	skb->data -= len;
	DEBUG_NET_WARN_ON_ONCE(skb->data < skb->head);
	skb->len  += len;
	return skb->data;
}

static inline void *__skb_pull(struct sk_buff *skb, unsigned int len)
{
	DEBUG_NET_WARN_ON_ONCE(len > INT_MAX);

	skb->len -= len;
	if (unlikely(skb->len < skb->data_len)) {
		…
		BUG();
	}
	return skb->data += len;
}

/* [course note, not copied] skb_put(), skb_push() and skb_pull() in
 * net/core/skbuff.c are the
 * checked versions: skb_put() calls skb_over_panic() if tail > end,
 * skb_push() calls skb_under_panic() if data < head, and skb_pull()
 * returns NULL if len > skb->len. */`;

export const RX_LISTING = `/* include/linux/netdevice.h, Linux 7.0 (excerpts) */
struct napi_struct {
	unsigned long		state;
	struct list_head	poll_list;
	int			weight;
	…
	int			(*poll)(struct napi_struct *, int);
	…
	struct net_device	*dev;
	…
};

#define NAPI_POLL_WEIGHT 64

static inline bool napi_schedule(struct napi_struct *n)
{
	if (napi_schedule_prep(n)) {
		__napi_schedule(n);
		return true;
	}

	return false;
}

bool napi_complete_done(struct napi_struct *n, int work_done);

struct packet_type {
	__be16			type;	/* This is really htons(ether_type). */
	bool			ignore_outgoing;
	struct net_device	*dev;	/* NULL is wildcarded here	     */
	…
	int			(*func) (struct sk_buff *,
					 struct net_device *,
					 struct packet_type *,
					 struct net_device *);
	…
};`;

export const TX_LISTING = `/* include/linux/netdevice.h, Linux 7.0 (excerpts) */
enum netdev_tx {
	__NETDEV_TX_MIN	 = INT_MIN,	/* make sure enum is signed */
	NETDEV_TX_OK	 = 0x00,	/* driver took care of packet */
	NETDEV_TX_BUSY	 = 0x10,	/* driver tx path was busy*/
};

struct net_device_ops {
	int			(*ndo_open)(struct net_device *dev);
	int			(*ndo_stop)(struct net_device *dev);
	netdev_tx_t		(*ndo_start_xmit)(struct sk_buff *skb,
						  struct net_device *dev);
	…
};

static inline int dev_queue_xmit(struct sk_buff *skb)
{
	return __dev_queue_xmit(skb, NULL);
}`;

export const NF_LISTING = `/* include/uapi/linux/netfilter.h */
#define NF_DROP 0
#define NF_ACCEPT 1
#define NF_STOLEN 2
#define NF_QUEUE 3
#define NF_REPEAT 4

enum nf_inet_hooks {
	NF_INET_PRE_ROUTING,
	NF_INET_LOCAL_IN,
	NF_INET_FORWARD,
	NF_INET_LOCAL_OUT,
	NF_INET_POST_ROUTING,
	NF_INET_NUMHOOKS,
	…
};

/* include/linux/netfilter.h, Linux 7.0 */
struct nf_hook_ops {
	struct list_head	list;
	struct rcu_head		rcu;

	/* User fills in from here down. */
	nf_hookfn		*hook;
	struct net_device	*dev;
	void			*priv;
	u8			pf;
	enum nf_hook_ops_type	hook_ops_type:8;
	unsigned int		hooknum;
	/* Hooks are ordered in ascending priority. */
	int			priority;
};`;

export const GSO_LISTING = `/* include/linux/skbuff.h, Linux 7.0 (excerpts) */
#define CHECKSUM_NONE		0
#define CHECKSUM_UNNECESSARY	1
#define CHECKSUM_COMPLETE	2
#define CHECKSUM_PARTIAL	3

struct skb_shared_info {
	__u8		flags;
	__u8		meta_len;
	__u8		nr_frags;
	__u8		tx_flags;
	unsigned short	gso_size;	/* [course note] MSS of each segment */
	unsigned short	gso_segs;
	struct sk_buff	*frag_list;
	…
	unsigned int	gso_type;	/* [course note] SKB_GSO_TCPV4, … */
	…
	skb_frag_t	frags[MAX_SKB_FRAGS];
};`;
