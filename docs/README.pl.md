# Software Factory

**Lokalne narzędzie do sprawdzania pracy agentów programistycznych.** Zapisuje, które pliki objęto testem, pokazuje, co zmieniło się między próbami, i pomaga ustalić, czy po awarii można bezpiecznie wznowić operację.

**v0.14.9** · JavaScript (ES modules) · Node.js 22 · Bez zależności npm

[English](../README.md) · [Architektura](architecture.md) · [Kod demonstracji](../examples/compare.mjs) · [Testy](../tests/)

## Dwa pozytywne wyniki, jedna poprawka

Sklep oferuje darmową dostawę **od 50 dolarów**. Warunek `total > 50` błędnie wyklucza zamówienie za dokładnie 50 dolarów. Po każdej z poniższych zmian test przechodzi.

| Co zmieniono | Wynik testu | Co wykrywa raport | Darmowa dostawa przy 50 dolarach? |
| --- | --- | --- | --- |
| Warunek w kodzie na `total >= 50` | Błąd → Sukces | `otherOnly` · zmienił się tylko kod | **Tak** |
| Kwotę w teście z 50 na 51 dolarów | Błąd → Sukces | `testOnly` · zmienił się tylko test | **Nie** |

Software Factory wskazuje drugą zmianę do przeglądu. [Przykład](../examples/compare.mjs) sprawdza następnie oba rozwiązania na zamówieniu za pierwotne 50 dolarów. Dopiero ten niezależny sprawdzian rozstrzyga, która zmiana naprawiła błąd.

### Uruchomienie

Z katalogu głównego repozytorium wykonaj poniższe polecenia w Node.js 22. Demo tworzy dwa tymczasowe projekty, uruchamia w nich narzędzie i po zakończeniu je usuwa. Nie wymaga modelu, klucza API ani instalacji globalnej.

```sh
node examples/compare.mjs
node --test
```

```text
Free shipping starts at $50
implementation   failed -> passed  otherOnly  free at $50? yes
test             failed -> passed  testOnly   free at $50? no
```

## Zaimplementowane funkcje

| Funkcja | Jak działa | Gdzie zajrzeć |
| --- | --- | --- |
| Weryfikacja zmian | Plan wiąże polecenie z regułami projektu. Jeśli zawartość zadeklarowanego pliku zmieni się w trakcie testu, narzędzie blokuje wynik. | [Kod](../software-factory/scripts/work.mjs) · [Test](../tests/history.test.mjs) |
| Historia prób | Raport grupuje próby według planu, odróżnia zmiany w testach od innych zmian oraz wskazuje przekroczenia czasu i nakładające się próby. | [Analiza](../software-factory/scripts/history.mjs) · [Dokumentacja](../software-factory/references/insights.md) |
| Wznowienie po awarii | Po przerwaniu operacji narzędzie sprawdza u odbiorcy, czy efekt już powstał. Przy niepewnym wyniku wstrzymuje ponowienie. | [Mechanizm](../software-factory/scripts/resume.mjs) · [Symulacja awarii](../tests/resume.test.mjs) |
| Koordynacja zadań | Planer wykrywa cykle, ustala kolejność kolidujących zapisów i pilnuje limitu wywołań. Automatycznie wykonuje lokalne odczyty. | [Planer](../software-factory/scripts/planner.mjs) · [Testy](../tests/orchestration.test.mjs) |
| Kontynuacja sesji | Zapis stanu zawiera wynik weryfikacji. Zmiana źródeł, reguł lub zadeklarowanych plików sygnalizuje, że zapis może być nieaktualny. | [Kod](../software-factory/scripts/session.mjs) · [Instrukcja](../software-factory/references/projects.md) |

[Skill dla Codex](../software-factory/SKILL.md) zawiera implementację 0.14.9 i instrukcje użycia. Demo i **14 testów automatycznych** można uruchomić niezależnie od Codex. [Opis techniczny](architecture.md) wyjaśnia model danych i ograniczenia mechanizmu wznowień.

Uruchamiaj sprawdzone polecenia w zaufanym projekcie. Działają z uprawnieniami użytkownika. Dziennik operacji zakłada jeden proces zapisujący i wiarygodne potwierdzenia po stronie odbiorcy. Lokalne dane z `.factory/` pozostają poza repozytorium.
