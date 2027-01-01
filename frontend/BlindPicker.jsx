import React from "react";
import { bigBlindOptions } from "./game.js";
import "./blinds.css";

export function blindLabel(bigBlind = 20) {
  return (bigBlind / 2) + " / " + bigBlind;
}

export function BlindPicker({ value, onChange, disabled }) {
  return (
    <fieldset className="blind-picker" disabled={disabled}>
      <legend>小盲 / 大盲</legend>
      <div>
        {bigBlindOptions.map(amount => (
          <button type="button" key={amount} aria-pressed={value === amount}
            onClick={() => onChange(amount)}>
            {blindLabel(amount)}
          </button>
        ))}
      </div>
      <small>每人 2,000 筹码 · 同桌下一手沿用此档</small>
    </fieldset>
  );
}
