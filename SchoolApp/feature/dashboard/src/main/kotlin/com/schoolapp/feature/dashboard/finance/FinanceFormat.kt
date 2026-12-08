package com.schoolapp.feature.dashboard.finance

import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private val MonthFormat = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.ENGLISH)

/** `2026-10` → "October 2026". */
internal fun financeMonthLabel(month: String): String = runCatching { YearMonth.parse(month).format(MonthFormat) }.getOrDefault(month)

/** Collection rate in percent as a whole number: 82.4 → "82%", 160.0 → "160%". */
internal fun collectionRateLabel(rate: Double): String = "${rate.coerceAtLeast(0.0).roundToInt()}%"
