from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import re

from database import get_db
import models
import schemas
from auth import require_auth, require_role

router = APIRouter(prefix="/api/league", tags=["league"])


# ============== LEAGUE TABLES ==============

@router.get("/tables", response_model=List[schemas.LeagueTable])
def get_league_tables(
    our_team: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get all league tables, optionally filtered by our team"""
    query = db.query(models.LeagueTable)
    if our_team:
        query = query.filter(models.LeagueTable.our_team == our_team)
    tables = query.all()
    return tables


@router.get("/tables/{table_id}", response_model=schemas.LeagueTable)
def get_league_table(
    table_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get a specific league table with standings"""
    table = db.query(models.LeagueTable).filter(models.LeagueTable.id == table_id).first()
    if not table:
        raise HTTPException(status_code=404, detail="League table not found")
    return table


@router.post("/tables", response_model=schemas.LeagueTable)
def create_league_table(
    table: schemas.LeagueTableCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Create a new league table with optional standings"""
    db_table = models.LeagueTable(
        our_team=table.our_team,
        league_name=table.league_name,
        scrape_url=table.scrape_url,
    )
    db.add(db_table)
    db.commit()
    db.refresh(db_table)

    # Add standings if provided
    if table.standings:
        for standing in table.standings:
            db_standing = models.LeagueStanding(
                league_table_id=db_table.id,
                **standing.model_dump()
            )
            db.add(db_standing)
        db.commit()
        db.refresh(db_table)

    return db_table


@router.put("/tables/{table_id}", response_model=schemas.LeagueTable)
def update_league_table(
    table_id: int,
    table: schemas.LeagueTableUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Update league table metadata"""
    db_table = db.query(models.LeagueTable).filter(models.LeagueTable.id == table_id).first()
    if not db_table:
        raise HTTPException(status_code=404, detail="League table not found")

    update_data = table.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_table, field, value)

    db_table.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_table)
    return db_table


@router.delete("/tables/{table_id}")
def delete_league_table(
    table_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Delete a league table and all its standings"""
    db_table = db.query(models.LeagueTable).filter(models.LeagueTable.id == table_id).first()
    if not db_table:
        raise HTTPException(status_code=404, detail="League table not found")

    # Delete standings first
    db.query(models.LeagueStanding).filter(
        models.LeagueStanding.league_table_id == table_id
    ).delete()

    db.delete(db_table)
    db.commit()
    return {"message": "League table deleted"}


# ============== STANDINGS ==============

@router.post("/tables/{table_id}/standings", response_model=schemas.LeagueTable)
def update_standings(
    table_id: int,
    standings: List[schemas.LeagueStandingCreate],
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Replace all standings for a league table"""
    db_table = db.query(models.LeagueTable).filter(models.LeagueTable.id == table_id).first()
    if not db_table:
        raise HTTPException(status_code=404, detail="League table not found")

    # Delete existing standings
    db.query(models.LeagueStanding).filter(
        models.LeagueStanding.league_table_id == table_id
    ).delete()

    # Add new standings
    for standing in standings:
        db_standing = models.LeagueStanding(
            league_table_id=table_id,
            **standing.model_dump()
        )
        db.add(db_standing)

    db_table.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_table)
    return db_table


def parse_standings_from_html(html: str, our_team_name: str = None) -> list:
    """Parse standings from HTML content using BeautifulSoup"""
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, 'html.parser')
    standings = []
    tables = soup.find_all('table')

    for table in tables:
        rows = table.find_all('tr')
        if len(rows) < 2:  # Need at least 2 rows
            continue

        # Check if first row is a header
        header_row = rows[0]
        header_cells = header_row.find_all(['td', 'th'])
        header_texts = [cell.get_text().strip().lower() for cell in header_cells]
        header_combined = ' '.join(header_texts)

        has_header = any(word in header_combined for word in ['played', 'pts', 'points', 'game', 'win', 'team', 'club', 'pos', 'position'])

        data_rows = rows[1:] if has_header else rows

        for row in data_rows:
            cells = row.find_all(['td', 'th'])
            if len(cells) < 4:
                continue

            try:
                # Extract text from each cell, filtering out empty cells for analysis
                cell_texts = [cell.get_text().strip() for cell in cells]

                # Find position (first pure digit in first few cells)
                position = None
                position_idx = -1
                for i, text in enumerate(cell_texts[:5]):
                    if text.isdigit():
                        position = int(text)
                        position_idx = i
                        break

                # Find team name (first substantial text after position or in first 10 cells)
                team_name = None
                team_idx = -1
                start_search = position_idx + 1 if position_idx >= 0 else 0
                for i in range(start_search, min(len(cell_texts), 10)):
                    text = cell_texts[i]
                    # Team name: non-empty, not a number, at least 3 chars (to skip abbreviations)
                    if text and not text.lstrip('-').isdigit() and len(text) >= 3:
                        team_name = text
                        team_idx = i
                        break

                if not team_name:
                    continue

                # Extract the sequence of numbers after team name
                # Look for 8 consecutive numbers: P, W, D, L, GF, GA, GD, Pts
                numbers = []
                start_nums = team_idx + 1 if team_idx >= 0 else 0
                for i in range(start_nums, len(cell_texts)):
                    text = cell_texts[i].strip()
                    if text.lstrip('-').isdigit():
                        numbers.append(int(text))
                        # Stop after getting 8 numbers (standard table format)
                        if len(numbers) >= 8:
                            break
                    elif text and len(text) > 2 and not text.lstrip('-').isdigit():
                        # Hit another team name or text, stop
                        if len(numbers) >= 4:
                            break

                if len(numbers) >= 4:
                    standing = {
                        'position': position if position else len(standings) + 1,
                        'team_name': team_name,
                        'played': numbers[0] if len(numbers) > 0 else 0,
                        'won': numbers[1] if len(numbers) > 1 else 0,
                        'drawn': numbers[2] if len(numbers) > 2 else 0,
                        'lost': numbers[3] if len(numbers) > 3 else 0,
                        'goals_for': numbers[4] if len(numbers) > 4 else 0,
                        'goals_against': numbers[5] if len(numbers) > 5 else 0,
                        'goal_difference': numbers[6] if len(numbers) > 6 else 0,
                        'points': numbers[7] if len(numbers) > 7 else numbers[-1],
                        'is_our_team': 1 if our_team_name and our_team_name.lower() in team_name.lower() else 0
                    }
                    standings.append(standing)
            except Exception:
                continue

        if standings:
            break

    return standings


def _find_best_match(options, search_text: str):
    """Find the best matching option from a list of (element, text) pairs.

    Priority: exact match > substring match > all-words match.
    Returns the matching element or None.
    """
    search_lower = search_text.lower().strip()
    substring_matches = []
    word_matches = []

    # Extract search words (strip punctuation for flexible matching)
    search_words = [w.strip('(),.') for w in search_lower.split() if len(w.strip('(),.')) > 0]

    for el, text in options:
        text_lower = text.lower().strip()
        if text_lower == search_lower:
            return el  # Exact match - return immediately
        if search_lower in text_lower:
            substring_matches.append((el, text_lower))
        elif text_lower in search_lower:
            substring_matches.append((el, text_lower))
        elif search_words:
            # Check if ALL search words appear in the option text
            matched_words = sum(1 for w in search_words if w in text_lower)
            if matched_words == len(search_words):
                word_matches.append((el, text_lower, matched_words))

    # Prefer substring matches (most specific first)
    if substring_matches:
        substring_matches.sort(key=lambda x: len(x[1]), reverse=True)
        return substring_matches[0][0]

    # Fall back to word matches (prefer shortest option = most specific)
    if word_matches:
        word_matches.sort(key=lambda x: len(x[1]))
        return word_matches[0][0]

    return None


def scrape_with_playwright_sync(url: str, dropdown_selection: str = None) -> str:
    """Use Playwright headless browser to scrape JavaScript-rendered pages (sync version).

    Args:
        url: The URL to scrape
        dropdown_selection: Optional text to match in dropdown options
    """
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="Playwright not installed. Run: pip install playwright && playwright install chromium"
        )

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.set_default_timeout(90000)

        try:
            print(f"Navigating to {url}...")
            page.goto(url, wait_until='domcontentloaded', timeout=90000)
            print("Page loaded, waiting for content...")
            page.wait_for_timeout(5000)
            print("Content ready")

            if dropdown_selection:
                selected = False

                # --- Element UI (.el-select) dropdowns ---
                el_selects = page.query_selector_all('.el-select')
                for i, el_select in enumerate(el_selects):
                    try:
                        el_select.click()
                        page.wait_for_timeout(800)

                        # Only consider VISIBLE items (from the currently open panel)
                        all_items = page.query_selector_all('.el-select-dropdown__item')
                        visible_options = []
                        for item in all_items:
                            if item.is_visible():
                                visible_options.append((item, item.inner_text().strip()))

                        print(f"  Dropdown {i}: {len(visible_options)} visible options")

                        match = _find_best_match(visible_options, dropdown_selection)
                        if match:
                            match_text = match.inner_text().strip()
                            print(f"  Selected: '{match_text}'")
                            match.click()
                            page.wait_for_timeout(1500)
                            page.wait_for_load_state('networkidle')
                            page.wait_for_timeout(2000)
                            selected = True
                            break
                        else:
                            print(f"  No match in dropdown {i}, closing...")
                            page.click('body')
                            page.wait_for_timeout(500)
                    except Exception as e:
                        print(f"  Dropdown {i} error: {e}")
                        page.click('body')
                        page.wait_for_timeout(300)
                        continue

                # --- Native <select> elements (fallback) ---
                if not selected:
                    selects = page.query_selector_all('select')
                    for select in selects:
                        try:
                            options = select.query_selector_all('option')
                            native_options = [(opt, opt.inner_text().strip()) for opt in options]
                            match = _find_best_match(native_options, dropdown_selection)
                            if match:
                                value = match.get_attribute('value')
                                select.select_option(value=value)
                                page.wait_for_timeout(1500)
                                selected = True
                                break
                        except Exception:
                            continue

                if not selected:
                    print(f"  WARNING: Could not find dropdown option matching '{dropdown_selection}'")

            html = page.content()
        finally:
            browser.close()

    return html


async def scrape_with_playwright(url: str, dropdown_selection: str = None) -> str:
    """Use Playwright headless browser to scrape JavaScript-rendered pages.

    Args:
        url: The URL to scrape
        dropdown_selection: Optional text to match in dropdown options (e.g., "U18" will click any option containing "U18")
    """
    import asyncio
    # Run sync version in a thread to avoid event loop issues with FastAPI
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, scrape_with_playwright_sync, url, dropdown_selection)


@router.post("/tables/{table_id}/scrape", response_model=schemas.LeagueTable)
async def scrape_standings(
    table_id: int,
    request: schemas.LeagueTableScrapeRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Scrape standings from a URL and update the league table.

    First tries simple HTTP fetch, then falls back to headless browser for JS-rendered pages.
    """
    db_table = db.query(models.LeagueTable).filter(models.LeagueTable.id == table_id).first()
    if not db_table:
        raise HTTPException(status_code=404, detail="League table not found")

    try:
        import httpx
        from bs4 import BeautifulSoup
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="Web scraping dependencies not installed. Please install httpx and beautifulsoup4."
        )

    standings = []

    print(f"=== SCRAPE REQUEST: {request.url} ===")
    print(f"Our team: {request.our_team_name}, Dropdown: {request.dropdown_selection}")

    # First, try simple HTTP fetch (faster)
    try:
        print("Trying simple HTTP fetch...")
        async with httpx.AsyncClient() as client:
            response = await client.get(request.url, follow_redirects=True, timeout=30.0)
            response.raise_for_status()

        print(f"Simple fetch got {len(response.text)} chars")
        standings = parse_standings_from_html(response.text, request.our_team_name)
        print(f"Simple fetch parsed {len(standings)} standings")
    except Exception as e:
        print(f"Simple fetch failed: {e}")

    # If simple fetch didn't find standings, try Playwright (headless browser)
    if not standings:
        try:
            print("Trying headless browser scraping...")
            html = await scrape_with_playwright(request.url, request.dropdown_selection)
            print(f"Playwright got {len(html)} chars")
            standings = parse_standings_from_html(html, request.our_team_name)
            print(f"Playwright parsed {len(standings)} standings")
        except HTTPException:
            raise
        except Exception as e:
            import traceback
            traceback.print_exc()
            raise HTTPException(
                status_code=400,
                detail=f"Headless browser scraping failed: {type(e).__name__}: {str(e)}"
            )

    print(f"=== FINAL: {len(standings)} standings ===")

    if not standings:
        raise HTTPException(
            status_code=400,
            detail="Could not find a valid standings table on the page. The page may have an unusual format. Please enter standings manually."
        )

    # Update standings in database
    db.query(models.LeagueStanding).filter(
        models.LeagueStanding.league_table_id == table_id
    ).delete()

    for standing_data in standings:
        db_standing = models.LeagueStanding(
            league_table_id=table_id,
            **standing_data
        )
        db.add(db_standing)

    db_table.scrape_url = request.url
    db_table.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_table)

    return db_table
