package io.github.atiohaidar.urusdiri

/** Teks polos dari luar menjadi format catatan. Pasangannya `dariPolos` di public/js/teks.js. */
object Teks {
    const val MAKS = 200_000
    private val cek = Regex("""^( *)(?:[-*•◦‣]\s+)?(?:\[([ xX]?)]|([☐☑✓✔]))\s*(.*)$""")
    private val butir = Regex("""^( *)(?:[-*•◦‣]|(\d+)[.)])\s+(.*)$""")
    private val tanda = Regex("""^( *)(?=# |- |\d+\. |!\[]\(foto:)""")

    fun dariPolos(teks: String) =
        teks
            .replace("\r\n", "\n")
            .replace('\r', '\n')
            .replace('\u00a0', ' ')
            .replace("\u0000", "")
            .replace("\t", "  ")
            .trim()
            .split("\n")
            .joinToString("\n") { b ->
                val c = cek.find(b)
                val l = butir.find(b)
                if (c != null && !c.groupValues[4].startsWith("("))
                    masuk(c) +
                        (if ((c.groupValues[2] + c.groupValues[3]).any { it in "xX☑✓✔" }) "- [x] "
                        else "- [ ] ") +
                        luput(c.groupValues[4])
                else if (l != null)
                    masuk(l) +
                        (if (l.groupValues[2].isEmpty())
                            "- " + luput(l.groupValues[3]).replace(Regex("^\\["), "\\\\[")
                        else "1. " + luput(l.groupValues[3]))
                else luput(b).replace(tanda, "$1\\\\")
            }

    private fun masuk(m: MatchResult) = "  ".repeat(minOf(3, m.groupValues[1].length / 2))

    private fun luput(s: String) = s.replace("\\", "\\\\").replace("*", "\\*")

    /**
     * Kutipan JSON yang hurufnya persis sama dengan JSON.stringify, supaya isi yang sama tidak
     * dikira berbeda.
     */
    fun kutip(s: String) =
        buildString(s.length + 16) {
            append('"')
            s.forEachIndexed { i, c ->
                when {
                    c == '"' -> append("\\\"")
                    c == '\\' -> append("\\\\")
                    c == '\n' -> append("\\n")
                    c == '\r' -> append("\\r")
                    c == '\t' -> append("\\t")
                    c == '\b' -> append("\\b")
                    c == '\u000c' -> append("\\f")
                    c < ' ' ||
                        c.isHighSurrogate() && !(i + 1 < s.length && s[i + 1].isLowSurrogate()) ||
                        c.isLowSurrogate() && !(i > 0 && s[i - 1].isHighSurrogate()) ->
                        append("\\u%04x".format(c.code))
                    else -> append(c)
                }
            }
            append('"')
        }
}
