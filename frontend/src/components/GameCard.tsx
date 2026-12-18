import { Link } from "react-router-dom";
import type { Game } from "../lib/api";
import { baht } from "../lib/format";
import { useSession } from "../lib/session";
import { Cover } from "./ui";

export default function GameCard({ game }: { game: Game }) {
  const { ownedIds, cartIds } = useSession();
  const owned = ownedIds.includes(game.id);
  return (
    <Link to={`/games/${game.slug}`} className="card game-card">
      <Cover url={game.coverUrl} title={game.title} />
      <div className="game-card__body">
        <span className="game-card__cat">{game.category.name}</span>
        <strong className="game-card__title">{game.title}</strong>
        <span className="game-card__dev">{game.developer.studioName}</span>
        <div className="game-card__foot">
          <span className="price">{baht(game.price)}</span>
          {owned ? <span className="tag tag--ok">มีในคลังแล้ว</span> : cartIds.includes(game.id) ? <span className="tag">อยู่ในตะกร้า</span> : null}
        </div>
      </div>
    </Link>
  );
}
