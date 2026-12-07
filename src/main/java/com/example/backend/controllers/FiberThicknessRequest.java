package com.example.backend.controllers;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record FiberThicknessRequest(
        @NotNull @Min(1) @Max(12) Integer thickness) {
}
