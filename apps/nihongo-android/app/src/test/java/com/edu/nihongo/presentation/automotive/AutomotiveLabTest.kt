package com.edu.nihongo.presentation.automotive

import org.junit.Assert.assertEquals
import org.junit.Test

class AutomotiveLabTest {
    @Test
    fun temperature_is_clamped_to_supported_range() {
        assertEquals(16, clampTemperature(10))
        assertEquals(22, clampTemperature(22))
        assertEquals(30, clampTemperature(35))
    }

    @Test
    fun ignition_cycles_through_vehicle_states() {
        assertEquals(IgnitionState.ACCESSORY, ignitionAfterTurn(IgnitionState.OFF))
        assertEquals(IgnitionState.ON, ignitionAfterTurn(IgnitionState.ACCESSORY))
        assertEquals(IgnitionState.OFF, ignitionAfterTurn(IgnitionState.ON))
        assertEquals(IgnitionState.ON, ignitionAfterTurn(IgnitionState.START))
    }
}
