// Short learning notes. Exporter field reference: https://www.ntop.org/guides/nprobe/cli_options.html
export const featureMeaning = {
  L7_PROTO: 'An application-layer protocol code. A larger numeric code does not inherently mean a more dangerous protocol.',
  IN_BYTES: 'Bytes recorded in the flow’s incoming direction.',
  OUT_BYTES: 'Bytes recorded in the flow’s outgoing direction.',
  IN_PKTS: 'Packets recorded in the flow’s incoming direction.',
  OUT_PKTS: 'Packets recorded in the flow’s outgoing direction.',
  CLIENT_TCP_FLAGS: 'TCP control flags observed on the client side, encoded as a bitmask rather than a count.',
  SERVER_TCP_FLAGS: 'TCP control flags observed on the server side, encoded as a bitmask rather than a count.',
  FLOW_DURATION_MILLISECONDS: 'The flow duration, measured in milliseconds.',
  MAX_IP_PKT_LEN: 'The largest IP packet length recorded for this flow.',
  DST_TO_SRC_SECOND_BYTES: 'The exporter’s second-by-second byte field in the destination-to-source direction, shown as stored in this dataset.',
  RETRANSMITTED_OUT_BYTES: 'Bytes retransmitted in the outgoing direction.',
  RETRANSMITTED_OUT_PKTS: 'Packets retransmitted in the outgoing direction.',
  DST_TO_SRC_AVG_THROUGHPUT: 'Average throughput recorded in the destination-to-source direction.',
  TCP_WIN_MAX_IN: 'The largest TCP window recorded in the incoming direction.',
  ICMP_TYPE: 'The encoded category of an ICMP control message.',
  DNS_QUERY_TYPE: 'A numeric code describing the type of DNS record requested.',
};
