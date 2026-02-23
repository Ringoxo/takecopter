import type { Database } from 'sql.js';
import { v4 as uuidv4 } from 'uuid';
import type {
  ID,
  ISODateString,
  StoryLine,
  Slice,
  LineSliceRef,
  JunctionSegment,
  OutlineCard,
  CardLink,
  OutlineDraft,
  OutlineSnapshot,
  SliceStatus,
  LineType,
  OutlineCardType,
  CardLinkType,
} from '../types/outline';

function now(): ISODateString {
  return new Date().toISOString();
}

function sqlText(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function parseJsonArray<T>(json: string | null): T[] {
  if (!json) return [];
  try {
    return JSON.parse(json) as T[];
  } catch {
    return [];
  }
}

export interface OutlineData {
  storyId: ID;
  lines: Record<ID, StoryLine>;
  slices: Record<ID, Slice>;
  lineSliceRefs: Record<ID, LineSliceRef>;
  junctionSegments: Record<ID, JunctionSegment>;
  cards: Record<ID, OutlineCard>;
  cardLinks: Record<ID, CardLink>;
  orphanageSliceIds: ID[];
  floatingSliceIds: ID[];
  trashSliceIds: ID[];
}

export interface SnapshotData {
  id: ID;
  storyId: ID;
  name: string;
  source: 'USER' | 'AUTO_BACKUP';
  draftContentJson: string;
  createdAt: ISODateString;
}

export class OutlineRepository {
  private dbPromise: Promise<Database> | null = null;
  private getDb: () => Promise<Database>;

  constructor(getDb: () => Promise<Database>) {
    this.getDb = getDb;
  }

  private async ensureDb(): Promise<Database> {
    if (!this.dbPromise) {
      this.dbPromise = this.getDb();
    }
    return this.dbPromise;
  }

  setupSchema(db: Database): void {
    db.exec(`
      CREATE TABLE IF NOT EXISTS outline_lines (
        id TEXT PRIMARY KEY,
        story_id TEXT NOT NULL,
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        source_line_id TEXT,
        source_slice_id TEXT,
        is_orphan INTEGER DEFAULT 0,
        original_source_name TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS outline_slices (
        id TEXT PRIMARY KEY,
        story_id TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT DEFAULT '',
        narrative_time TEXT,
        narrative_location TEXT,
        narrative_characters TEXT,
        status TEXT NOT NULL DEFAULT 'FLOATING',
        reference_count INTEGER DEFAULT 0,
        trashed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS outline_line_slice_refs (
        id TEXT PRIMARY KEY,
        line_id TEXT NOT NULL,
        slice_id TEXT NOT NULL,
        position REAL NOT NULL,
        junction_segment_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (line_id) REFERENCES outline_lines(id) ON DELETE CASCADE,
        FOREIGN KEY (slice_id) REFERENCES outline_slices(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS outline_junction_segments (
        id TEXT PRIMARY KEY,
        story_id TEXT NOT NULL,
        participating_line_ids TEXT NOT NULL,
        slice_order TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS outline_cards (
        id TEXT PRIMARY KEY,
        story_id TEXT NOT NULL,
        type TEXT NOT NULL,
        custom_type_name TEXT,
        title TEXT NOT NULL,
        summary TEXT,
        content TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS outline_card_links (
        id TEXT PRIMARY KEY,
        slice_id TEXT NOT NULL,
        card_id TEXT NOT NULL,
        link_type TEXT NOT NULL,
        custom_link_type_name TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (slice_id) REFERENCES outline_slices(id) ON DELETE CASCADE,
        FOREIGN KEY (card_id) REFERENCES outline_cards(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS outline_snapshots (
        id TEXT PRIMARY KEY,
        story_id TEXT NOT NULL,
        name TEXT NOT NULL,
        source TEXT NOT NULL,
        draft_content_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS outline_slice_status (
        story_id TEXT NOT NULL,
        orphanage_slice_ids TEXT DEFAULT '[]',
        floating_slice_ids TEXT DEFAULT '[]',
        trash_slice_ids TEXT DEFAULT '[]',
        PRIMARY KEY (story_id)
      );

      CREATE INDEX IF NOT EXISTS idx_outline_lines_story ON outline_lines(story_id);
      CREATE INDEX IF NOT EXISTS idx_outline_slices_story ON outline_slices(story_id);
      CREATE INDEX IF NOT EXISTS idx_outline_refs_line ON outline_line_slice_refs(line_id);
      CREATE INDEX IF NOT EXISTS idx_outline_refs_slice ON outline_line_slice_refs(slice_id);
      CREATE INDEX IF NOT EXISTS idx_outline_junctions_story ON outline_junction_segments(story_id);
      CREATE INDEX IF NOT EXISTS idx_outline_cards_story ON outline_cards(story_id);
      CREATE INDEX IF NOT EXISTS idx_outline_card_links_slice ON outline_card_links(slice_id);
      CREATE INDEX IF NOT EXISTS idx_outline_card_links_card ON outline_card_links(card_id);
      CREATE INDEX IF NOT EXISTS idx_outline_snapshots_story ON outline_snapshots(story_id);
    `);
  }

  async loadOutline(storyId: ID): Promise<OutlineData> {
    const db = await this.ensureDb();

    const lines: Record<ID, StoryLine> = {};
    const linesResult = db.exec(
      `SELECT id, story_id, type, name, color, source_line_id, source_slice_id, is_orphan, original_source_name, created_at, updated_at
       FROM outline_lines WHERE story_id = ${sqlText(storyId)}`
    );
    if (linesResult[0]) {
      for (const row of linesResult[0].values) {
        const line: StoryLine = {
          id: String(row[0]),
          storyId: String(row[1]),
          type: String(row[2]) as LineType,
          name: String(row[3]),
          color: String(row[4]),
          sourceLineId: row[5] ? String(row[5]) : undefined,
          sourceSliceId: row[6] ? String(row[6]) : undefined,
          isOrphan: Boolean(row[7]),
          originalSourceLineName: row[8] ? String(row[8]) : undefined,
          createdAt: String(row[9]),
          updatedAt: String(row[10]),
        };
        lines[line.id] = line;
      }
    }

    const slices: Record<ID, Slice> = {};
    const slicesResult = db.exec(
      `SELECT id, story_id, title, content, narrative_time, narrative_location, narrative_characters, status, reference_count, trashed_at, created_at, updated_at
       FROM outline_slices WHERE story_id = ${sqlText(storyId)}`
    );
    if (slicesResult[0]) {
      for (const row of slicesResult[0].values) {
        const slice: Slice = {
          id: String(row[0]),
          storyId: String(row[1]),
          title: String(row[2]),
          content: String(row[3] ?? ''),
          narrativeTime: row[4] ? String(row[4]) : undefined,
          narrativeLocation: row[5] ? String(row[5]) : undefined,
          narrativeCharacters: row[6] ? parseJsonArray<string>(String(row[6])) : undefined,
          status: String(row[7]) as SliceStatus,
          referenceCount: Number(row[8]),
          trashedAt: row[9] ? String(row[9]) : undefined,
          createdAt: String(row[10]),
          updatedAt: String(row[11]),
        };
        slices[slice.id] = slice;
      }
    }

    const lineSliceRefs: Record<ID, LineSliceRef> = {};
    const lineIds = Object.keys(lines);
    if (lineIds.length > 0) {
      const refsResult = db.exec(
        `SELECT id, line_id, slice_id, position, junction_segment_id, created_at
         FROM outline_line_slice_refs WHERE line_id IN (${lineIds.map((id) => sqlText(id)).join(',')})`
      );
      if (refsResult[0]) {
        for (const row of refsResult[0].values) {
          const ref: LineSliceRef = {
            id: String(row[0]),
            lineId: String(row[1]),
            sliceId: String(row[2]),
            position: Number(row[3]),
            junctionSegmentId: row[4] ? String(row[4]) : null,
            createdAt: String(row[5]),
          };
          lineSliceRefs[ref.id] = ref;
        }
      }
    }

    const junctionSegments: Record<ID, JunctionSegment> = {};
    const segmentsResult = db.exec(
      `SELECT id, story_id, participating_line_ids, slice_order, created_at, updated_at
       FROM outline_junction_segments WHERE story_id = ${sqlText(storyId)}`
    );
    if (segmentsResult[0]) {
      for (const row of segmentsResult[0].values) {
        const segment: JunctionSegment = {
          id: String(row[0]),
          storyId: String(row[1]),
          participatingLineIds: parseJsonArray(String(row[2])),
          sliceOrder: parseJsonArray(String(row[3])),
          createdAt: String(row[4]),
          updatedAt: String(row[5]),
        };
        junctionSegments[segment.id] = segment;
      }
    }

    const cards: Record<ID, OutlineCard> = {};
    const cardsResult = db.exec(
      `SELECT id, story_id, type, custom_type_name, title, summary, content, created_at, updated_at
       FROM outline_cards WHERE story_id = ${sqlText(storyId)}`
    );
    if (cardsResult[0]) {
      for (const row of cardsResult[0].values) {
        const card: OutlineCard = {
          id: String(row[0]),
          storyId: String(row[1]),
          type: String(row[2]) as OutlineCardType,
          customTypeName: row[3] ? String(row[3]) : undefined,
          title: String(row[4]),
          summary: row[5] ? String(row[5]) : undefined,
          content: row[6] ? String(row[6]) : undefined,
          createdAt: String(row[7]),
          updatedAt: String(row[8]),
        };
        cards[card.id] = card;
      }
    }

    const cardLinks: Record<ID, CardLink> = {};
    const cardIds = Object.keys(cards);
    if (cardIds.length > 0) {
      const linksResult = db.exec(
        `SELECT id, slice_id, card_id, link_type, custom_link_type_name, created_at
         FROM outline_card_links WHERE card_id IN (${cardIds.map((id) => sqlText(id)).join(',')})`
      );
      if (linksResult[0]) {
        for (const row of linksResult[0].values) {
          const link: CardLink = {
            id: String(row[0]),
            sliceId: String(row[1]),
            cardId: String(row[2]),
            linkType: String(row[3]) as CardLinkType,
            customLinkTypeName: row[4] ? String(row[4]) : undefined,
            createdAt: String(row[5]),
          };
          cardLinks[link.id] = link;
        }
      }
    }

    const statusResult = db.exec(
      `SELECT orphanage_slice_ids, floating_slice_ids, trash_slice_ids
       FROM outline_slice_status WHERE story_id = ${sqlText(storyId)}`
    );
    let orphanageSliceIds: ID[] = [];
    let floatingSliceIds: ID[] = [];
    let trashSliceIds: ID[] = [];
    if (statusResult[0] && statusResult[0].values[0]) {
      orphanageSliceIds = parseJsonArray(String(statusResult[0].values[0][0] ?? '[]'));
      floatingSliceIds = parseJsonArray(String(statusResult[0].values[0][1] ?? '[]'));
      trashSliceIds = parseJsonArray(String(statusResult[0].values[0][2] ?? '[]'));
    }

    return {
      storyId,
      lines,
      slices,
      lineSliceRefs,
      junctionSegments,
      cards,
      cardLinks,
      orphanageSliceIds,
      floatingSliceIds,
      trashSliceIds,
    };
  }

  async saveOutline(data: OutlineData, persist: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();

    db.exec('BEGIN');
    try {
      db.exec(`DELETE FROM outline_line_slice_refs WHERE line_id IN (SELECT id FROM outline_lines WHERE story_id = ${sqlText(data.storyId)})`);
      db.exec(`DELETE FROM outline_card_links WHERE card_id IN (SELECT id FROM outline_cards WHERE story_id = ${sqlText(data.storyId)})`);
      db.exec(`DELETE FROM outline_lines WHERE story_id = ${sqlText(data.storyId)}`);
      db.exec(`DELETE FROM outline_slices WHERE story_id = ${sqlText(data.storyId)}`);
      db.exec(`DELETE FROM outline_junction_segments WHERE story_id = ${sqlText(data.storyId)}`);
      db.exec(`DELETE FROM outline_cards WHERE story_id = ${sqlText(data.storyId)}`);
      db.exec(`DELETE FROM outline_slice_status WHERE story_id = ${sqlText(data.storyId)}`);

      for (const line of Object.values(data.lines)) {
        db.exec(
          `INSERT INTO outline_lines (id, story_id, type, name, color, source_line_id, source_slice_id, is_orphan, original_source_name, created_at, updated_at)
           VALUES (${sqlText(line.id)}, ${sqlText(line.storyId)}, ${sqlText(line.type)}, ${sqlText(line.name)}, ${sqlText(line.color)},
                   ${line.sourceLineId ? sqlText(line.sourceLineId) : 'NULL'}, ${line.sourceSliceId ? sqlText(line.sourceSliceId) : 'NULL'},
                   ${line.isOrphan ? 1 : 0}, ${line.originalSourceLineName ? sqlText(line.originalSourceLineName) : 'NULL'},
                   ${sqlText(line.createdAt)}, ${sqlText(line.updatedAt)})`
        );
      }

      for (const slice of Object.values(data.slices)) {
        db.exec(
          `INSERT INTO outline_slices (id, story_id, title, content, narrative_time, narrative_location, narrative_characters, status, reference_count, trashed_at, created_at, updated_at)
           VALUES (${sqlText(slice.id)}, ${sqlText(slice.storyId)}, ${sqlText(slice.title)}, ${sqlText(slice.content)},
                   ${slice.narrativeTime ? sqlText(slice.narrativeTime) : 'NULL'}, ${slice.narrativeLocation ? sqlText(slice.narrativeLocation) : 'NULL'},
                   ${slice.narrativeCharacters ? sqlText(JSON.stringify(slice.narrativeCharacters)) : 'NULL'},
                   ${sqlText(slice.status)}, ${slice.referenceCount}, ${slice.trashedAt ? sqlText(slice.trashedAt) : 'NULL'},
                   ${sqlText(slice.createdAt)}, ${sqlText(slice.updatedAt)})`
        );
      }

      for (const ref of Object.values(data.lineSliceRefs)) {
        db.exec(
          `INSERT INTO outline_line_slice_refs (id, line_id, slice_id, position, junction_segment_id, created_at)
           VALUES (${sqlText(ref.id)}, ${sqlText(ref.lineId)}, ${sqlText(ref.sliceId)}, ${ref.position},
                   ${ref.junctionSegmentId ? sqlText(ref.junctionSegmentId) : 'NULL'}, ${sqlText(ref.createdAt)})`
        );
      }

      for (const segment of Object.values(data.junctionSegments)) {
        db.exec(
          `INSERT INTO outline_junction_segments (id, story_id, participating_line_ids, slice_order, created_at, updated_at)
           VALUES (${sqlText(segment.id)}, ${sqlText(segment.storyId)}, ${sqlText(JSON.stringify(segment.participatingLineIds))},
                   ${sqlText(JSON.stringify(segment.sliceOrder))}, ${sqlText(segment.createdAt)}, ${sqlText(segment.updatedAt)})`
        );
      }

      for (const card of Object.values(data.cards)) {
        db.exec(
          `INSERT INTO outline_cards (id, story_id, type, custom_type_name, title, summary, content, created_at, updated_at)
           VALUES (${sqlText(card.id)}, ${sqlText(card.storyId)}, ${sqlText(card.type)},
                   ${card.customTypeName ? sqlText(card.customTypeName) : 'NULL'},
                   ${sqlText(card.title)}, ${card.summary ? sqlText(card.summary) : 'NULL'},
                   ${card.content ? sqlText(card.content) : 'NULL'}, ${sqlText(card.createdAt)}, ${sqlText(card.updatedAt)})`
        );
      }

      for (const link of Object.values(data.cardLinks)) {
        db.exec(
          `INSERT INTO outline_card_links (id, slice_id, card_id, link_type, custom_link_type_name, created_at)
           VALUES (${sqlText(link.id)}, ${sqlText(link.sliceId)}, ${sqlText(link.cardId)}, ${sqlText(link.linkType)},
                   ${link.customLinkTypeName ? sqlText(link.customLinkTypeName) : 'NULL'}, ${sqlText(link.createdAt)})`
        );
      }

      db.exec(
        `INSERT OR REPLACE INTO outline_slice_status (story_id, orphanage_slice_ids, floating_slice_ids, trash_slice_ids)
         VALUES (${sqlText(data.storyId)}, ${sqlText(JSON.stringify(data.orphanageSliceIds))},
                 ${sqlText(JSON.stringify(data.floatingSliceIds))}, ${sqlText(JSON.stringify(data.trashSliceIds))})`
      );

      db.exec('COMMIT');
      await persist();
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  async createLine(
    storyId: ID,
    type: LineType,
    name: string,
    color: string,
    sourceLineId?: ID,
    sourceSliceId?: ID,
    persist?: () => Promise<void>
  ): Promise<StoryLine> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const line: StoryLine = {
      id,
      storyId,
      type,
      name,
      color,
      sourceLineId,
      sourceSliceId,
      isOrphan: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_lines (id, story_id, type, name, color, source_line_id, source_slice_id, is_orphan, created_at, updated_at)
       VALUES (${sqlText(line.id)}, ${sqlText(line.storyId)}, ${sqlText(line.type)}, ${sqlText(line.name)}, ${sqlText(line.color)},
               ${line.sourceLineId ? sqlText(line.sourceLineId) : 'NULL'}, ${line.sourceSliceId ? sqlText(line.sourceSliceId) : 'NULL'},
               0, ${sqlText(line.createdAt)}, ${sqlText(line.updatedAt)})`
    );

    if (persist) await persist();
    return line;
  }

  async updateLine(lineId: ID, updates: Partial<Pick<StoryLine, 'name' | 'color' | 'isOrphan' | 'originalSourceLineName'>>, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    const timestamp = now();
    const setParts: string[] = [`updated_at = ${sqlText(timestamp)}`];

    if (updates.name !== undefined) setParts.push(`name = ${sqlText(updates.name)}`);
    if (updates.color !== undefined) setParts.push(`color = ${sqlText(updates.color)}`);
    if (updates.isOrphan !== undefined) setParts.push(`is_orphan = ${updates.isOrphan ? 1 : 0}`);
    if (updates.originalSourceLineName !== undefined) {
      setParts.push(`original_source_name = ${sqlText(updates.originalSourceLineName)}`);
    }

    db.exec(`UPDATE outline_lines SET ${setParts.join(', ')} WHERE id = ${sqlText(lineId)}`);
    if (persist) await persist();
  }

  async deleteLine(lineId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_line_slice_refs WHERE line_id = ${sqlText(lineId)}`);
    db.exec(`DELETE FROM outline_lines WHERE id = ${sqlText(lineId)}`);
    if (persist) await persist();
  }

  async createSlice(
    storyId: ID,
    title: string,
    content: string,
    narrativeTime?: string,
    narrativeLocation?: string,
    narrativeCharacters?: string[],
    persist?: () => Promise<void>
  ): Promise<Slice> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const slice: Slice = {
      id,
      storyId,
      title,
      content,
      narrativeTime,
      narrativeLocation,
      narrativeCharacters,
      status: 'FLOATING' as SliceStatus,
      referenceCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_slices (id, story_id, title, content, narrative_time, narrative_location, narrative_characters, status, reference_count, created_at, updated_at)
       VALUES (${sqlText(slice.id)}, ${sqlText(slice.storyId)}, ${sqlText(slice.title)}, ${sqlText(slice.content)},
               ${slice.narrativeTime ? sqlText(slice.narrativeTime) : 'NULL'}, ${slice.narrativeLocation ? sqlText(slice.narrativeLocation) : 'NULL'},
               ${slice.narrativeCharacters ? sqlText(JSON.stringify(slice.narrativeCharacters)) : 'NULL'},
               ${sqlText(slice.status)}, 0, ${sqlText(slice.createdAt)}, ${sqlText(slice.updatedAt)})`
    );

    if (persist) await persist();
    return slice;
  }

  async updateSlice(sliceId: ID, updates: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation' | 'narrativeCharacters' | 'status' | 'referenceCount' | 'trashedAt'>>, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    const timestamp = now();
    const setParts: string[] = [`updated_at = ${sqlText(timestamp)}`];

    if (updates.title !== undefined) setParts.push(`title = ${sqlText(updates.title)}`);
    if (updates.content !== undefined) setParts.push(`content = ${sqlText(updates.content)}`);
    if (updates.narrativeTime !== undefined) setParts.push(`narrative_time = ${sqlText(updates.narrativeTime)}`);
    if (updates.narrativeLocation !== undefined) setParts.push(`narrative_location = ${sqlText(updates.narrativeLocation)}`);
    if (updates.narrativeCharacters !== undefined) setParts.push(`narrative_characters = ${sqlText(JSON.stringify(updates.narrativeCharacters))}`);
    if (updates.status !== undefined) setParts.push(`status = ${sqlText(updates.status)}`);
    if (updates.referenceCount !== undefined) setParts.push(`reference_count = ${updates.referenceCount}`);
    if (updates.trashedAt !== undefined) setParts.push(`trashed_at = ${sqlText(updates.trashedAt)}`);

    db.exec(`UPDATE outline_slices SET ${setParts.join(', ')} WHERE id = ${sqlText(sliceId)}`);
    if (persist) await persist();
  }

  async deleteSlice(sliceId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_line_slice_refs WHERE slice_id = ${sqlText(sliceId)}`);
    db.exec(`DELETE FROM outline_card_links WHERE slice_id = ${sqlText(sliceId)}`);
    db.exec(`DELETE FROM outline_slices WHERE id = ${sqlText(sliceId)}`);
    if (persist) await persist();
  }

  async createLineSliceRef(
    lineId: ID,
    sliceId: ID,
    position: number,
    junctionSegmentId?: ID,
    persist?: () => Promise<void>
  ): Promise<LineSliceRef> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const ref: LineSliceRef = {
      id,
      lineId,
      sliceId,
      position,
      junctionSegmentId: junctionSegmentId ?? null,
      createdAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_line_slice_refs (id, line_id, slice_id, position, junction_segment_id, created_at)
       VALUES (${sqlText(ref.id)}, ${sqlText(ref.lineId)}, ${sqlText(ref.sliceId)}, ${ref.position},
               ${ref.junctionSegmentId ? sqlText(ref.junctionSegmentId) : 'NULL'}, ${sqlText(ref.createdAt)})`
    );

    if (persist) await persist();
    return ref;
  }

  async deleteLineSliceRef(refId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_line_slice_refs WHERE id = ${sqlText(refId)}`);
    if (persist) await persist();
  }

  async deleteLineSliceRefsByLine(lineId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_line_slice_refs WHERE line_id = ${sqlText(lineId)}`);
    if (persist) await persist();
  }

  async createJunctionSegment(
    storyId: ID,
    participatingLineIds: ID[],
    sliceOrder: ID[],
    persist?: () => Promise<void>
  ): Promise<JunctionSegment> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const segment: JunctionSegment = {
      id,
      storyId,
      participatingLineIds,
      sliceOrder,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_junction_segments (id, story_id, participating_line_ids, slice_order, created_at, updated_at)
       VALUES (${sqlText(segment.id)}, ${sqlText(segment.storyId)}, ${sqlText(JSON.stringify(segment.participatingLineIds))},
               ${sqlText(JSON.stringify(segment.sliceOrder))}, ${sqlText(segment.createdAt)}, ${sqlText(segment.updatedAt)})`
    );

    if (persist) await persist();
    return segment;
  }

  async updateJunctionSegment(segmentId: ID, updates: Partial<Pick<JunctionSegment, 'participatingLineIds' | 'sliceOrder'>>, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    const timestamp = now();
    const setParts: string[] = [`updated_at = ${sqlText(timestamp)}`];

    if (updates.participatingLineIds !== undefined) {
      setParts.push(`participating_line_ids = ${sqlText(JSON.stringify(updates.participatingLineIds))}`);
    }
    if (updates.sliceOrder !== undefined) {
      setParts.push(`slice_order = ${sqlText(JSON.stringify(updates.sliceOrder))}`);
    }

    db.exec(`UPDATE outline_junction_segments SET ${setParts.join(', ')} WHERE id = ${sqlText(segmentId)}`);
    if (persist) await persist();
  }

  async deleteJunctionSegment(segmentId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_junction_segments WHERE id = ${sqlText(segmentId)}`);
    if (persist) await persist();
  }

  async createCard(
    storyId: ID,
    type: OutlineCardType,
    title: string,
    summary?: string,
    content?: string,
    customTypeName?: string,
    persist?: () => Promise<void>
  ): Promise<OutlineCard> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const card: OutlineCard = {
      id,
      storyId,
      type,
      customTypeName,
      title,
      summary,
      content,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_cards (id, story_id, type, custom_type_name, title, summary, content, created_at, updated_at)
       VALUES (${sqlText(card.id)}, ${sqlText(card.storyId)}, ${sqlText(card.type)},
               ${card.customTypeName ? sqlText(card.customTypeName) : 'NULL'},
               ${sqlText(card.title)}, ${card.summary ? sqlText(card.summary) : 'NULL'},
               ${card.content ? sqlText(card.content) : 'NULL'}, ${sqlText(card.createdAt)}, ${sqlText(card.updatedAt)})`
    );

    if (persist) await persist();
    return card;
  }

  async updateCard(cardId: ID, updates: Partial<Pick<OutlineCard, 'title' | 'summary' | 'content' | 'type' | 'customTypeName'>>, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    const timestamp = now();
    const setParts: string[] = [`updated_at = ${sqlText(timestamp)}`];

    if (updates.title !== undefined) setParts.push(`title = ${sqlText(updates.title)}`);
    if (updates.summary !== undefined) setParts.push(`summary = ${sqlText(updates.summary)}`);
    if (updates.content !== undefined) setParts.push(`content = ${sqlText(updates.content)}`);
    if (updates.type !== undefined) setParts.push(`type = ${sqlText(updates.type)}`);
    if (updates.customTypeName !== undefined) setParts.push(`custom_type_name = ${sqlText(updates.customTypeName)}`);

    db.exec(`UPDATE outline_cards SET ${setParts.join(', ')} WHERE id = ${sqlText(cardId)}`);
    if (persist) await persist();
  }

  async deleteCard(cardId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_card_links WHERE card_id = ${sqlText(cardId)}`);
    db.exec(`DELETE FROM outline_cards WHERE id = ${sqlText(cardId)}`);
    if (persist) await persist();
  }

  async createCardLink(
    sliceId: ID,
    cardId: ID,
    linkType: CardLinkType,
    customLinkTypeName?: string,
    persist?: () => Promise<void>
  ): Promise<CardLink> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const link: CardLink = {
      id,
      sliceId,
      cardId,
      linkType,
      customLinkTypeName,
      createdAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_card_links (id, slice_id, card_id, link_type, custom_link_type_name, created_at)
       VALUES (${sqlText(link.id)}, ${sqlText(link.sliceId)}, ${sqlText(link.cardId)}, ${sqlText(link.linkType)},
               ${link.customLinkTypeName ? sqlText(link.customLinkTypeName) : 'NULL'}, ${sqlText(link.createdAt)})`
    );

    if (persist) await persist();
    return link;
  }

  async deleteCardLink(linkId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_card_links WHERE id = ${sqlText(linkId)}`);
    if (persist) await persist();
  }

  async updateSliceStatusLists(
    storyId: ID,
    orphanageSliceIds: ID[],
    floatingSliceIds: ID[],
    trashSliceIds: ID[],
    persist?: () => Promise<void>
  ): Promise<void> {
    const db = await this.ensureDb();
    db.exec(
      `INSERT OR REPLACE INTO outline_slice_status (story_id, orphanage_slice_ids, floating_slice_ids, trash_slice_ids)
       VALUES (${sqlText(storyId)}, ${sqlText(JSON.stringify(orphanageSliceIds))},
               ${sqlText(JSON.stringify(floatingSliceIds))}, ${sqlText(JSON.stringify(trashSliceIds))})`
    );
    if (persist) await persist();
  }

  async createSnapshot(
    storyId: ID,
    name: string,
    source: 'USER' | 'AUTO_BACKUP',
    draftContentJson: string,
    persist?: () => Promise<void>
  ): Promise<OutlineSnapshot> {
    const db = await this.ensureDb();
    const id = uuidv4();
    const timestamp = now();
    const snapshot: OutlineSnapshot = {
      id,
      storyId,
      name,
      source,
      draftContentJson,
      createdAt: timestamp,
    };

    db.exec(
      `INSERT INTO outline_snapshots (id, story_id, name, source, draft_content_json, created_at)
       VALUES (${sqlText(snapshot.id)}, ${sqlText(snapshot.storyId)}, ${sqlText(snapshot.name)},
               ${sqlText(snapshot.source)}, ${sqlText(snapshot.draftContentJson)}, ${sqlText(snapshot.createdAt)})`
    );

    if (persist) await persist();
    return snapshot;
  }

  async loadSnapshots(storyId: ID): Promise<OutlineSnapshot[]> {
    const db = await this.ensureDb();
    const result = db.exec(
      `SELECT id, story_id, name, source, draft_content_json, created_at
       FROM outline_snapshots WHERE story_id = ${sqlText(storyId)} ORDER BY created_at DESC`
    );

    if (!result[0]) return [];

    return result[0].values.map((row) => ({
      id: String(row[0]),
      storyId: String(row[1]),
      name: String(row[2]),
      source: String(row[3]) as 'USER' | 'AUTO_BACKUP',
      draftContentJson: String(row[4]),
      createdAt: String(row[5]),
    }));
  }

  async loadSnapshot(snapshotId: ID): Promise<OutlineSnapshot | null> {
    const db = await this.ensureDb();
    const result = db.exec(
      `SELECT id, story_id, name, source, draft_content_json, created_at
       FROM outline_snapshots WHERE id = ${sqlText(snapshotId)} LIMIT 1`
    );

    if (!result[0] || !result[0].values[0]) return null;

    const row = result[0].values[0];
    return {
      id: String(row[0]),
      storyId: String(row[1]),
      name: String(row[2]),
      source: String(row[3]) as 'USER' | 'AUTO_BACKUP',
      draftContentJson: String(row[4]),
      createdAt: String(row[5]),
    };
  }

  async deleteSnapshot(snapshotId: ID, persist?: () => Promise<void>): Promise<void> {
    const db = await this.ensureDb();
    db.exec(`DELETE FROM outline_snapshots WHERE id = ${sqlText(snapshotId)}`);
    if (persist) await persist();
  }

  draftToData(draft: OutlineDraft): OutlineData {
    return {
      storyId: draft.storyId,
      lines: { ...draft.lines },
      slices: { ...draft.slices },
      lineSliceRefs: { ...draft.lineSliceRefs },
      junctionSegments: { ...draft.junctionSegments },
      cards: { ...draft.cards },
      cardLinks: { ...draft.cardLinks },
      orphanageSliceIds: [...draft.orphanageSliceIds],
      floatingSliceIds: [...draft.floatingSliceIds],
      trashSliceIds: [...draft.trashSliceIds],
    };
  }

  dataToDraft(data: OutlineData): OutlineDraft {
    return {
      id: uuidv4(),
      storyId: data.storyId,
      lines: { ...data.lines },
      slices: { ...data.slices },
      lineSliceRefs: { ...data.lineSliceRefs },
      junctionSegments: { ...data.junctionSegments },
      cards: { ...data.cards },
      cardLinks: { ...data.cardLinks },
      orphanageSliceIds: [...data.orphanageSliceIds],
      floatingSliceIds: [...data.floatingSliceIds],
      trashSliceIds: [...data.trashSliceIds],
      createdAt: now(),
      updatedAt: now(),
    };
  }
}

export function createOutlineRepository(getDb: () => Promise<Database>): OutlineRepository {
  return new OutlineRepository(getDb);
}
