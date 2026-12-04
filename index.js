import { sanitize } from '@haraka/utils'

/** @typedef {string | string[]} Msg reply text; an array makes a multi-line reply */
/** @typedef {number | string} Code SMTP reply code; ignored unless it's three digits starting with 2, 4 or 5 */

// Enhanced Status Codes, see RFCs in README#References
const enum_status_codes = [
  [ // X.0.XXX Other or Undefined Status        (unspecified)
    "Other undefined status",                                          // X.0.0
  ],
  [ // X.1.XXX Addressing Status                (addr_*)        RFC 3463, 3886, 7505
    "Other address status",                                            // X.1.0
    "Bad destination mailbox address",                                 // X.1.1
    "Bad destination system address",                                  // X.1.2
    "Bad destination mailbox address syntax",                          // X.1.3
    "Destination mailbox address ambiguous",                           // X.1.4
    "Destination address valid",                                       // X.1.5
    "Destination mailbox has moved, No forwarding address",            // X.1.6
    "Bad sender's mailbox address syntax",                             // X.1.7
    "Bad sender's system address",                                     // X.1.8
    "Message relayed to non-compliant mailer",                         // X.1.9  RFC 3886
    "Recipient address has null MX",                                   // X.1.10 RFC 7505
  ],
  [ // X.2.XXX Mailbox Status                   (mbox_*)
    "Other or undefined mailbox status",                               // X.2.0
    "Mailbox disabled, not accepting messages",                        // X.2.1
    "Mailbox full",                                                    // X.2.2
    "Message length exceeds administrative limit",                     // X.2.3
    "Mailing list expansion problem",                                  // X.2.4
  ],
  [ // X.3.XXX Mail System Status               (sys_*)         RFC 3463, 6710
    "Other or undefined mail system status",                           // X.3.0
    "Mail system full",                                                // X.3.1
    "System not accepting network messages",                           // X.3.2
    "System not capable of selected features",                         // X.3.3
    "Message too big for system",                                      // X.3.4
    "System incorrectly configured",                                   // X.3.5
    "Requested priority was changed",                                  // X.3.6  RFC 6710
  ],
  [ // X.4.XXX Network and Routing Status       (net_*)
    "Other or undefined network or routing status",                    // X.4.0
    "No answer from host",                                             // X.4.1
    "Bad connection",                                                  // X.4.2
    "Directory server failure",                                        // X.4.3
    "Unable to route",                                                 // X.4.4
    "Mail system congestion",                                          // X.4.5
    "Routing loop detected",                                           // X.4.6
    "Delivery time expired",                                           // X.4.7
  ],
  [ // X.5.XXX Mail Delivery Protocol Status    (proto_*)
    "Other or undefined protocol status",                              // X.5.0
    "Invalid command",                                                 // X.5.1
    "Syntax error",                                                    // X.5.2
    "Too many recipients",                                             // X.5.3
    "Invalid command arguments",                                       // X.5.4
    "Wrong protocol version",                                          // X.5.5
    "Authentication Exchange line is too long",                        // X.5.6
  ],
  [ // X.6.XXX Message Content or Media Status  (media_*)
    "Other or undefined media error",                                  // X.6.0
    "Media not supported",                                             // X.6.1
    "Conversion required and prohibited",                              // X.6.2
    "Conversion required but not supported",                           // X.6.3
    "Conversion with loss performed",                                  // X.6.4
    "Conversion failed",                                               // X.6.5
    "Message content not available",                                   // X.6.6  RFC 4468
    "Non-ASCII addresses not permitted for that sender/recipient",     // X.6.7  RFC 6531
    "UTF-8 string reply is required, but not permitted by the SMTP client", // X.6.8  RFC 6531
    "UTF-8 header message cannot be transferred to one or more recipients", // X.6.9  RFC 6531
    "UTF-8 string reply is required, but not permitted by the SMTP client", // X.6.10 RFC 6531, deprecated duplicate of X.6.8
  ],
  [ // X.7.XXX Security or Policy Status        (sec_*)         RFC 3463, 4954, 5248, 6710, 7293, 7372, 7505
    "Other or undefined security status",                              // X.7.0
    "Delivery not authorized, message refused",                        // X.7.1
    "Mailing list expansion prohibited",                               // X.7.2
    "Security conversion required but not possible",                   // X.7.3
    "Security features not supported",                                 // X.7.4
    "Cryptographic failure",                                           // X.7.5
    "Cryptographic algorithm not supported",                           // X.7.6
    "Message integrity failure",                                       // X.7.7
    "Authentication credentials invalid",                              // X.7.8  RFC 4954
    "Authentication mechanism is too weak",                            // X.7.9  RFC 4954
    "Encryption Needed",                                               // X.7.10 RFC 5248
    "Encryption required for requested authentication mechanism",       // X.7.11 RFC 4954
    "A password transition is needed",                                 // X.7.12 RFC 4954
    "User Account Disabled",                                           // X.7.13 RFC 5248
    "Trust relationship required",                                     // X.7.14 RFC 5248
    "Priority Level is too low",                                       // X.7.15 RFC 6710
    "Message is too big for the specified priority",                   // X.7.16 RFC 6710
    "Mailbox owner has changed",                                       // X.7.17 RFC 7293
    "Domain owner has changed",                                        // X.7.18 RFC 7293
    "RRVS test cannot be completed",                                   // X.7.19 RFC 7293
    "No passing DKIM signature found",                                 // X.7.20 RFC 7372
    "No acceptable DKIM signature found",                              // X.7.21 RFC 7372
    "No valid author-matched DKIM signature found",                    // X.7.22 RFC 7372
    "SPF validation failed",                                           // X.7.23 RFC 7372
    "SPF validation error",                                            // X.7.24 RFC 7372
    "Reverse DNS validation failed",                                   // X.7.25 RFC 7372
    "Multiple authentication checks failed",                           // X.7.26 RFC 7372
    "Sender address has null MX",                                      // X.7.27 RFC 7505
    "Mail flood detected",                                             // X.7.28 draft-levine-mailbomb-header
    "ARC validation failure",                                          // X.7.29 RFC 8617
    "REQUIRETLS support required",                                     // X.7.30 RFC 8689
  ]
];

// an empty reply would leave the client waiting
/** @param {Msg} [msg] */
const text = (msg) => (Array.isArray(msg) && !msg.length ? undefined : msg)

class DSN {
  /**
   * @param {Code | null} [code]
   * @param {Msg} [msg] defaults to the status text for subject.detail
   * @param {number | null} [def] code to use when code isn't a valid reply code
   * @param {number} [subject] X.<subject>.X
   * @param {number} [detail] X.X.<detail>
   */
  constructor (code, msg, def, subject, detail) {
    /** @type {Code} */
    this.code = (/^[245]\d{2}$/.exec(code)) ? code : def || 450;
    this.msg = text(msg);
    this.cls = parseInt(String(this.code)[0]);
    this.sub = subject || 0;
    this.det = detail || 0;
    this.default_msg = ((enum_status_codes[this.sub]) ? enum_status_codes[this.sub][this.det] : '') || '';

    // multi-line replies — copy the array (C1) and sanitize each element
    if (Array.isArray(this.msg)) {
      this.reply = [];
      for (const m of this.msg.map((msg) => sanitize(msg))) {
        this.reply.push(`${[this.cls, this.sub, this.det].join('.')} ${m}`);
      }
      return
    }

    this.reply = `${[this.cls, this.sub, this.det].join('.')} ${sanitize(this.msg || this.default_msg)}`;
  }

  /** @returns {string} */
  toString () {
    return Array.isArray(this.reply) ? this.reply.join('\n') : this.reply;
  }

  /**
   * @param {Code | null} [code]
   * @param {Msg} [msg]
   * @param {number} [subject]
   * @param {number} [detail]
   */
  static create (code, msg, subject, detail) {
    return new DSN(code, msg, null, subject, detail);
  }

  /** @param {Msg} [msg] @param {Code} [code] */
  static unspecified (msg, code) {                  return new DSN(code, msg, 450, 0, 0); }

  // addr_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_unspecified (msg, code) {             return new DSN(code, msg, 450, 1, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_bad_dest_mbox (msg, code) {           return new DSN(code, msg, 550, 1, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static no_such_user (msg, code) {                 return new DSN(code, text(msg) || 'No such user', 550, 1, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_bad_dest_system (msg, code) {         return new DSN(code, msg, 550, 1, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_bad_dest_syntax (msg, code) {         return new DSN(code, msg, 550, 1, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_dest_ambigous (msg, code) {           return new DSN(code, msg, 450, 1, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_rcpt_ok (msg, code) {                 return new DSN(code, msg, 250, 1, 5); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_mbox_moved (msg, code) {              return new DSN(code, msg, 550, 1, 6); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_bad_from_syntax (msg, code) {         return new DSN(code, msg, 550, 1, 7); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_bad_from_system (msg, code) {         return new DSN(code, msg, 550, 1, 8); }

  // mbox_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static mbox_unspecified (msg, code) {             return new DSN(code, msg, 450, 2, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static mbox_disabled (msg, code) {                return new DSN(code, msg, 550, 2, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static mbox_full (msg, code) {                    return new DSN(code, msg, 450, 2, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static mbox_msg_too_long (msg, code) {            return new DSN(code, msg, 550, 2, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static mbox_list_expansion_problem (msg, code) {  return new DSN(code, msg, 450, 2, 4); }

  // sys_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_unspecified (msg, code) {              return new DSN(code, msg, 450, 3, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_disk_full (msg, code) {                return new DSN(code, msg, 450, 3, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_not_accepting_mail (msg, code) {       return new DSN(code, msg, 450, 3, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_not_supported (msg, code) {            return new DSN(code, msg, 450, 3, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_msg_too_big (msg, code) {              return new DSN(code, msg, 550, 3, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sys_incorrectly_configured (msg, code) {   return new DSN(code, msg, 450, 3, 5); }

  // net_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_unspecified (msg, code) {              return new DSN(code, msg, 450, 4, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_no_answer (msg, code) {                return new DSN(code, msg, 450, 4, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_bad_connection (msg, code) {           return new DSN(code, msg, 450, 4, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_directory_server_failed (msg, code) {  return new DSN(code, msg, 450, 4, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static temp_resolver_failed (msg, code) {         return new DSN(code, text(msg) || 'Temporary address resolution failure', 450, 4, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_unable_to_route (msg, code) {          return new DSN(code, msg, 550, 4, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_system_congested (msg, code) {         return new DSN(code, msg, 450, 4, 5); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_routing_loop (msg, code) {             return new DSN(code, msg, 550, 4, 6); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static too_many_hops (msg, code) {                return new DSN(code, text(msg) || 'Too many hops', 550, 4, 6); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static net_delivery_time_expired (msg, code) {    return new DSN(code, msg, 550, 4, 7); }

  // proto_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_unspecified (msg, code) {            return new DSN(code, msg, 450, 5, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_invalid_command (msg, code) {        return new DSN(code, msg, 550, 5, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_syntax_error (msg, code) {           return new DSN(code, msg, 550, 5, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_too_many_rcpts (msg, code) {         return new DSN(code, msg, 450, 5, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_invalid_cmd_args (msg, code) {       return new DSN(code, msg, 550, 5, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static proto_wrong_version (msg, code) {          return new DSN(code, msg, 450, 5, 5); }

  // media_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_unspecified (msg, code) {            return new DSN(code, msg, 450, 6, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_unsupported (msg, code) {            return new DSN(code, msg, 550, 6, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_conv_prohibited (msg, code) {        return new DSN(code, msg, 550, 6, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_conv_unsupported (msg, code) {       return new DSN(code, msg, 450, 6, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_conv_lossy (msg, code) {             return new DSN(code, msg, 450, 6, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_conv_failed (msg, code) {            return new DSN(code, msg, 450, 6, 5); }

  // sec_*
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_unspecified (msg, code) {              return new DSN(code, text(msg) || 'Other or undefined security status', 450, 7, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_unauthorized (msg, code) {             return new DSN(code, msg, 550, 7, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static bad_sender_ip (msg, code) {                return new DSN(code, text(msg) || 'Bad sender IP', 550, 7, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static relaying_denied (msg, code) {              return new DSN(code, text(msg) || 'Relaying denied', 550, 7, 1); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_list_expn_prohibited (msg, code) {     return new DSN(code, msg, 550, 7, 2); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_conv_failed (msg, code) {              return new DSN(code, msg, 550, 7, 3); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_feature_unsupported (msg, code) {      return new DSN(code, msg, 550, 7, 4); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_crypto_failure (msg, code) {           return new DSN(code, msg, 550, 7, 5); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_crypto_algo_unsupported (msg, code) {  return new DSN(code, msg, 450, 7, 6); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_msg_integrity_failure (msg, code) {    return new DSN(code, msg, 550, 7, 7); }

  // RFC4954
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_succeeded (msg, code) {               return new DSN(code, text(msg) || 'Authentication Succeeded', 235, 7, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_pass_transition_needed (msg, code) {  return new DSN(code, msg, 432, 7, 12); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_temp_fail (msg, code) {               return new DSN(code, text(msg) || 'Temporary authentication failure', 454, 7, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_too_weak (msg, code) {                return new DSN(code, msg, 534, 7, 9); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_invalid (msg, code) {                 return new DSN(code, msg, 535, 7, 8); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_exch_too_long (msg, code) {           return new DSN(code, msg, 500, 5, 6)}
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_required (msg, code) {                return new DSN(code, text(msg) || 'Authentication required', 530, 7, 0); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static auth_crypt_required (msg, code) {          return new DSN(code, msg, 538, 7, 11); }

  // RFC 7505 — null MX
  /** @param {Msg} [msg] @param {Code} [code] */
  static addr_null_mx (msg, code) {                 return new DSN(code, msg, 556, 1, 10); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_null_mx_sender (msg, code) {           return new DSN(code, msg, 550, 7, 27); }

  // RFC 7372 — email authentication
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_dkim_no_pass (msg, code) {             return new DSN(code, msg, 550, 7, 20); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_dkim_not_acceptable (msg, code) {      return new DSN(code, msg, 550, 7, 21); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_dkim_no_author_match (msg, code) {     return new DSN(code, msg, 550, 7, 22); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_spf_fail (msg, code) {                 return new DSN(code, msg, 550, 7, 23); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_spf_error (msg, code) {                return new DSN(code, msg, 451, 7, 24); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_rdns_fail (msg, code) {                return new DSN(code, msg, 550, 7, 25); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_multi_auth_fail (msg, code) {          return new DSN(code, msg, 550, 7, 26); }

  // RFC 6531 — SMTPUTF8
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_non_ascii_addr (msg, code) {         return new DSN(code, msg, 553, 6, 7); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_utf8_reply_required (msg, code) {    return new DSN(code, msg, 553, 6, 8); }
  /** @param {Msg} [msg] @param {Code} [code] */
  static media_utf8_header_rejected (msg, code) {   return new DSN(code, msg, 550, 6, 9); }

  // RFC 8617 — ARC
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_arc_fail (msg, code) {                 return new DSN(code, msg, 550, 7, 29); }

  // RFC 8689 — REQUIRETLS
  /** @param {Msg} [msg] @param {Code} [code] */
  static sec_requiretls_required (msg, code) {      return new DSN(code, msg, 550, 7, 30); }
}

export { DSN as default, DSN as 'module.exports' }
