import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { regionName } from "../../i18n/game-text";
import type { CharacterGender, LandingRegion } from "../../shared/api/http";
import "../../shared/ui/forms.css";

const GENDERS: CharacterGender[] = ["female", "male"];
const REGIONS: LandingRegion[] = ["north", "south", "east", "west", "center"];

interface CharacterSetupProps {
  busy: boolean;
  onSubmit: (gender: CharacterGender, region: LandingRegion) => Promise<void>;
}

export function CharacterSetup({ busy, onSubmit }: CharacterSetupProps) {
  const { t } = useTranslation();
  const [gender, setGender] = useState<CharacterGender>("female");
  const [landingRegion, setLandingRegion] = useState<LandingRegion>("north");

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit(gender, landingRegion);
  }

  return (
    <section className="auth-page">
      <form className="form-panel setup-panel" onSubmit={submit}>
        <span className="eyebrow">{t("setup.eyebrow")}</span>
        <h1>{t("setup.title")}</h1>
        <p>{t("setup.intro")}</p>
        <fieldset>
          <legend>{t("setup.gender")}</legend>
          {GENDERS.map((value) => (
            <label className="choice-option" key={value}>
              <input
                checked={gender === value}
                name="gender"
                onChange={() => setGender(value)}
                type="radio"
                value={value}
              />
              {t(`gender.${value}`)}
            </label>
          ))}
        </fieldset>
        <label>
          {t("setup.landingRegion")}
          <select
            value={landingRegion}
            onChange={(event) =>
              setLandingRegion(event.target.value as LandingRegion)
            }
          >
            {REGIONS.map((region) => (
              <option key={region} value={region}>
                {regionName(region)}
              </option>
            ))}
          </select>
        </label>
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? t("setup.saving") : t("setup.submit")}
        </button>
      </form>
    </section>
  );
}
