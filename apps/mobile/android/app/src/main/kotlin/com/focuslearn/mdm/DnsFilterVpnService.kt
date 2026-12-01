package com.focuslearn.mdm

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.nio.ByteBuffer
import kotlin.concurrent.thread

/**
 * Local DNS-only VpnService for category & custom-domain content filtering.
 * Enforced as Always-On VPN via DevicePolicyManager.setAlwaysOnVpnPackage in Device Owner mode.
 */
class DnsFilterVpnService : VpnService() {

    private var vpnInterface: ParcelFileDescriptor? = null
    @Volatile
    private var running = false

    private val blockedDomains = setOf(
        "doubleclick.net",
        "tiktok.com",
        "instagram.com",
    )

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!running) {
            running = true
            startTunnel()
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        runCatching { vpnInterface?.close() }
        super.onDestroy()
    }

    private fun startTunnel() {
        val builder = Builder()
            .setSession("FocusLearn DNS Filter")
            .addAddress("10.0.0.2", 32)
            .addDnsServer("10.0.0.1")
            .addRoute("10.0.0.1", 32)

        vpnInterface = builder.establish() ?: return
        val fd = vpnInterface!!.fileDescriptor

        thread(name = "focuslearn-dns-vpn", isDaemon = true) {
            val input = FileInputStream(fd)
            val output = FileOutputStream(fd)
            val packet = ByteArray(32767)
            while (running) {
                val len = runCatching { input.read(packet) }.getOrElse { -1 }
                if (len <= 0) continue
                handleIpPacket(packet, len, output)
            }
        }
    }

    private fun handleIpPacket(buf: ByteArray, len: Int, output: FileOutputStream) {
        if (len < 28) return
        val version = (buf[0].toInt() ushr 4) and 0x0F
        if (version != 4) return
        val ihl = (buf[0].toInt() and 0x0F) * 4
        val protocol = buf[9].toInt() and 0xFF
        if (protocol != 17 || len < ihl + 8) return // UDP only

        val dstPort = ((buf[ihl + 2].toInt() and 0xFF) shl 8) or (buf[ihl + 3].toInt() and 0xFF)
        if (dstPort != 53) return

        val dnsOffset = ihl + 8
        val dnsLen = len - dnsOffset
        if (dnsLen < 12) return

        val qname = parseDnsQname(buf, dnsOffset + 12, len)
        val isBlocked = blockedDomains.any { qname == it || qname.endsWith(".$it") }

        val dnsResponse = if (isBlocked) {
            buildNxDomainResponse(buf, dnsOffset, dnsLen)
        } else {
            forwardDns(buf, dnsOffset, dnsLen) ?: return
        }

        val ipResponse = wrapUdpIpV4Response(buf, ihl, dnsResponse)
        output.write(ipResponse)
    }

    private fun parseDnsQname(buf: ByteArray, start: Int, limit: Int): String {
        val labels = mutableListOf<String>()
        var idx = start
        while (idx < limit) {
            val labelLen = buf[idx].toInt() and 0xFF
            if (labelLen == 0) break
            idx++
            if (idx + labelLen > limit) break
            labels.add(String(buf, idx, labelLen, Charsets.US_ASCII))
            idx += labelLen
        }
        return labels.joinToString(".").lowercase()
    }

    private fun buildNxDomainResponse(req: ByteArray, offset: Int, len: Int): ByteArray {
        val resp = req.copyOfRange(offset, offset + len)
        resp[2] = (resp[2].toInt() or 0x80).toByte() // QR = 1 (Response)
        resp[3] = ((resp[3].toInt() and 0xF0) or 0x03).toByte() // RCODE = 3 (NXDOMAIN)
        return resp
    }

    private fun forwardDns(req: ByteArray, offset: Int, len: Int): ByteArray? {
        return runCatching {
            val socket = DatagramSocket()
            protect(socket)
            socket.soTimeout = 3000
            val query = req.copyOfRange(offset, offset + len)
            socket.send(DatagramPacket(query, query.size, InetAddress.getByName("1.1.1.1"), 53))
            val recvBuf = ByteArray(4096)
            val pkt = DatagramPacket(recvBuf, recvBuf.size)
            socket.receive(pkt)
            socket.close()
            recvBuf.copyOfRange(0, pkt.length)
        }.getOrNull()
    }

    private fun wrapUdpIpV4Response(req: ByteArray, reqIhl: Int, udpPayload: ByteArray): ByteArray {
        val totalLen = 20 + 8 + udpPayload.size
        val out = ByteBuffer.allocate(totalLen)
        out.put(0x45.toByte()) // IPv4, IHL=5
        out.put(0x00.toByte())
        out.putShort(totalLen.toShort())
        out.putShort(0)
        out.putShort(0x4000.toShort())
        out.put(64.toByte()) // TTL
        out.put(17.toByte()) // UDP
        out.putShort(0) // Checksum placeholder
        out.put(req, 16, 4) // Swap src/dst IP
        out.put(req, 12, 4)

        // UDP header
        out.put(req, reqIhl + 2, 2) // dst port -> src port
        out.put(req, reqIhl, 2)     // src port -> dst port
        out.putShort((8 + udpPayload.size).toShort())
        out.putShort(0) // UDP checksum optional for IPv4
        out.put(udpPayload)

        val bytes = out.array()
        val csum = ipChecksum(bytes, 0, 20)
        bytes[10] = (csum ushr 8).toByte()
        bytes[11] = (csum and 0xFF).toByte()
        return bytes
    }

    private fun ipChecksum(buf: ByteArray, offset: Int, len: Int): Int {
        var sum = 0
        var i = offset
        while (i < offset + len) {
            val word = ((buf[i].toInt() and 0xFF) shl 8) or (buf[i + 1].toInt() and 0xFF)
            sum += word
            if ((sum and 0xFFFF0000.toInt()) != 0) {
                sum = (sum and 0xFFFF) + (sum ushr 16)
            }
            i += 2
        }
        return sum.inv() and 0xFFFF
    }
}
