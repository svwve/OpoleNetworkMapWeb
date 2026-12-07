package com.example.backend.controllers;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record DeviceIconSizeRequest(
        @NotNull @Min(12) @Max(64) Integer iconSize) {
}
